<?php

namespace App\Services\Uploads;

use InvalidArgumentException;

/**
 * Thrown when a contributor's upload request would push them past their
 * admin-set daily or weekly limit. Distinct from a generic
 * InvalidArgumentException so the HTTP layer can react with a clear,
 * quota-specific message instead of a generic validation error.
 */
class UploadQuotaExceededException extends InvalidArgumentException
{
}
