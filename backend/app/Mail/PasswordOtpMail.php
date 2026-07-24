<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\HtmlString;
use Illuminate\Support\Carbon;

class PasswordOtpMail extends Mailable
{
    use SerializesModels;

    public $user;
    public $otp;
    public $expiresAt;

    public function __construct($user, string $otp, $expiresAt)
    {
        $this->user = $user;
        $this->otp = $otp;
        $this->expiresAt = $expiresAt;
    }

    public function build()
    {
        return $this->subject('Your password reset OTP')
            ->view('emails.password_otp')
            ->with([
                'name' => $this->user->name,
                'otp' => $this->otp,
                'expiresAt' => $this->expiresAt->format('H:i A'),
            ]);
    }
}
