<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Password Reset OTP</title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #f5f7fa; margin: 0; padding: 0;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f7fa; padding: 40px 0;">
        <tr>
            <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.08);">
                    <tr>
                        <td style="padding: 32px; text-align: center; background-color: #1f2937; color: #ffffff;">
                            <h1 style="margin: 0; font-size: 24px; letter-spacing: 1px;">StockAI Marketplace</h1>
                            <p style="margin: 8px 0 0; color: #d1d5db;">Secure password reset OTP</p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 32px 32px 16px; color: #111827;">
                            <p style="font-size: 16px; margin: 0 0 16px;">Hello {{ $name }},</p>
                            <p style="font-size: 16px; line-height: 1.75; margin: 0 0 24px;">We received a request to reset your password. Use the verification code below before it expires in 2 minutes.</p>
                            <div style="padding: 24px; text-align: center; background-color: #f3f4f6; border-radius: 12px; margin-bottom: 24px;">
                                <span style="font-size: 32px; letter-spacing: 4px; font-weight: 700; color: #111827;">{{ $otp }}</span>
                            </div>
                            <p style="font-size: 16px; margin: 0 0 8px;"><strong>OTP expires at:</strong> {{ $expiresAt }}</p>
                            <p style="font-size: 16px; line-height: 1.75; margin: 16px 0 0;">If you did not request this, please ignore this email. Do not share the OTP with anyone.</p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 24px 32px 32px; background-color: #f9fafb; color: #6b7280; font-size: 14px;">
                            <p style="margin: 0;">Thank you,<br>Team StockAI Marketplace</p>
                            <p style="margin: 12px 0 0;">If you have questions, visit our support center.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
