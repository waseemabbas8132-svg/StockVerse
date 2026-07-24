<?php

namespace App\Services\Media;

use App\Models\Upload;

/**
 * Auto-decides Illustration/Vector submissions instead of parking every one
 * of them in the admin manual_review queue — there's no duplicate/NSFW/
 * quality-scoring AI for this content yet, so this deliberately only
 * catches clear-cut technical failures (corrupted file, blank canvas, empty
 * SVG) and rejects those; everything else — any normal, passable artwork —
 * auto-approves. This is a pass/fail floor, not a taste judgment: it never
 * rejects for being merely mediocre, only for being unusable.
 *
 * Returns a report shaped like the Python AI service's report (`status`,
 * `overall_score`, `reasons`) so it can go straight through
 * ReviewReportService::store() and get the exact same status/published_at/
 * review_json handling as a real AI or human decision.
 */
class ArtworkQualityGate
{
    // A canvas sampled down to 32x32 (1024 px) that still resolves to this
    // few distinct colors is, in practice, solid/near-solid — an accidental
    // blank export, not a deliberately flat-palette illustration (which
    // still has multiple shapes/fills, easily clearing this tiny floor).
    private const SAMPLE_SIZE = 32;
    private const MIN_DISTINCT_COLORS = 3;

    /** @return array{status: string, overall_score: int, reasons: array<int, string>} */
    public function evaluate(Upload $upload): array
    {
        $path = public_path($upload->file_path);
        $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));

        if (! is_file($path) || filesize($path) === 0) {
            return $this->rejected('The file could not be read — it may be corrupted.');
        }

        if ($extension === 'svg') {
            return $this->evaluateSvg($path);
        }

        if (in_array($extension, ['eps', 'ai'], true)) {
            // No practical way to inspect PostScript/Illustrator content
            // without a full interpreter — the existing upload validation
            // (min size, valid extension) is the only gate for these.
            return $this->approved();
        }

        return $this->evaluateRaster($path, $extension);
    }

    private function evaluateRaster(string $path, string $extension): array
    {
        if (! extension_loaded('gd')) {
            return $this->approved();
        }

        $source = match ($extension) {
            'jpg', 'jpeg' => @imagecreatefromjpeg($path),
            'png' => @imagecreatefrompng($path),
            'webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($path) : false,
            default => false,
        };

        if (! $source) {
            return $this->rejected('The image file could not be decoded — it may be corrupted.');
        }

        $sample = imagecreatetruecolor(self::SAMPLE_SIZE, self::SAMPLE_SIZE);
        imagecopyresampled($sample, $source, 0, 0, 0, 0, self::SAMPLE_SIZE, self::SAMPLE_SIZE, imagesx($source), imagesy($source));

        $colors = [];
        for ($x = 0; $x < self::SAMPLE_SIZE; $x++) {
            for ($y = 0; $y < self::SAMPLE_SIZE; $y++) {
                $colors[imagecolorat($sample, $x, $y)] = true;
                if (count($colors) >= self::MIN_DISTINCT_COLORS) {
                    break 2;
                }
            }
        }

        imagedestroy($sample);
        imagedestroy($source);

        if (count($colors) < self::MIN_DISTINCT_COLORS) {
            return $this->rejected('The image appears to be blank or a solid color.');
        }

        return $this->approved();
    }

    private function evaluateSvg(string $path): array
    {
        $contents = @file_get_contents($path);
        if ($contents === false || trim($contents) === '') {
            return $this->rejected('The SVG file could not be read.');
        }

        $previous = libxml_use_internal_errors(true);
        $xml = simplexml_load_string($contents);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        if ($xml === false) {
            return $this->rejected('The SVG file is not valid XML.');
        }

        // Any drawable element at all (nested inside <g>/<svg> groups too,
        // hence xpath over descendants) means there's real artwork here.
        // local-name() (not self::tag) because SVG's default xmlns makes
        // every element namespaced — an unprefixed name match would silently
        // match nothing.
        $names = ['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line', 'image', 'text', 'use'];
        $condition = implode(' or ', array_map(fn ($name) => "local-name()='{$name}'", $names));
        $drawable = $xml->xpath("//*[{$condition}]");

        if (empty($drawable)) {
            return $this->rejected('The SVG file appears to be empty — no visible shapes found.');
        }

        return $this->approved();
    }

    private function approved(): array
    {
        return ['status' => 'approved', 'overall_score' => 100, 'reasons' => []];
    }

    private function rejected(string $reason): array
    {
        return ['status' => 'rejected', 'overall_score' => 0, 'reasons' => [$reason]];
    }
}
