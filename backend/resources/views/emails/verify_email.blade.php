<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Verify your email</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f7fb; font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f7fb; padding: 40px 0;">
        <tr>
            <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 24px 80px rgba(15, 23, 42, 0.08);">
                    <tr>
                        <td style="padding: 32px 36px; text-align: center; background-color: #0f172a; color: #ffffff;">
                            <div style="display: inline-flex; align-items: center; gap: 12px; margin-bottom: 18px;">
                                <div style="width: 48px; height: 48px; border-radius: 14px; background: linear-gradient(135deg, #38bdf8 0%, #0ea5e9 100%); display: inline-flex; align-items: center; justify-content: center; color: #ffffff; font-weight: 700; font-size: 24px;">S</div>
                                <div style="text-align: left;">
                                    <p style="margin: 0; font-size: 18px; font-weight: 700; letter-spacing: 0.01em;">StockAI Marketplace</p>
                                    <p style="margin: 4px 0 0; color: rgba(255,255,255,0.72); font-size: 14px;">Account verification</p>
                                </div>
                            </div>
                            <h1 style="margin: 0; font-size: 28px; font-weight: 700; letter-spacing: -0.03em;">Verify your email address</h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 32px 36px; color: #111827;">
                            <p style="margin: 0 0 24px; font-size: 16px; line-height: 1.75; color: #475569;">Hi {{ $user->name }},</p>
                            <p style="margin: 0 0 24px; font-size: 16px; line-height: 1.75; color: #475569;">Welcome to StockAI Marketplace. Your new account needs one final step to activate — confirming that this email address belongs to you.</p>

                            <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin: 0 0 32px;">
                                <tr>
                                    <td align="center">
                                        <a href="{{ $url }}" style="display: inline-block; background-color: #0ea5e9; color: #ffffff; text-decoration: none; padding: 16px 28px; border-radius: 16px; font-weight: 700; font-size: 15px;">Verify email address</a>
                                    </td>
                                </tr>
                            </table>

                            <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.75; color: #64748b;">This link will expire in 60 minutes. If you didn’t request an account with this email, you can safely ignore this message.</p>

                            <div style="padding: 20px; border: 1px solid #e2e8f0; border-radius: 18px; background-color: #f8fafc;">
                                <p style="margin: 0 0 12px; font-size: 14px; font-weight: 700; color: #0f172a;">Verification URL</p>
                                <p style="margin: 0; font-size: 13px; line-height: 1.7; word-break: break-all; color: #334155;">{{ $url }}</p>
                            </div>

                            <p style="margin: 24px 0 0; font-size: 14px; color: #64748b; line-height: 1.75;">If the button above does not work, copy and paste the full URL into your browser.</p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 24px 36px 32px; background-color: #f8fafc; color: #64748b; font-size: 14px; line-height: 1.75;">
                            <p style="margin: 0 0 8px;">Need help?</p>
                            <p style="margin: 0;">Contact our support team if you have questions about your account.</p>
                            <p style="margin: 20px 0 0; font-size: 12px; color: #94a3b8;">StockAI Marketplace • Secure account activation • 60 minute verification window</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
