<?php

return [
    // Percentage added on top of the plan price as the platform's fee.
    'platform_fee_percent' => env('MARKETPLACE_PLATFORM_FEE_PERCENT', 10),

    // Sales tax percentage (0 = none).
    'tax_percent' => env('MARKETPLACE_TAX_PERCENT', 0),

    'currency' => env('MARKETPLACE_CURRENCY', 'PKR'),

    // Minutes a signed download link stays valid.
    'download_link_ttl' => env('MARKETPLACE_DOWNLOAD_TTL_MINUTES', 5),

    // Contact address shown to users during account-deletion recovery, and
    // days a deleted account stays recoverable before being purged for good.
    'admin_contact_email' => env('MARKETPLACE_ADMIN_CONTACT_EMAIL', 'admin@gmail.com'),
    'account_deletion_grace_days' => env('MARKETPLACE_ACCOUNT_DELETION_GRACE_DAYS', 30),
];
