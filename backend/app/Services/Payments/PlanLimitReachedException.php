<?php

namespace App\Services\Payments;

use InvalidArgumentException;

/**
 * Thrown when a customer tries to claim a download from their plan pool but
 * has none left. Distinct from the generic InvalidArgumentException the rest
 * of OrderService throws so the controller can react specially — trigger the
 * upgrade email and tell the frontend to show the limit-reached popup —
 * while still being catchable generically anywhere that only cares "this
 * order couldn't be created."
 */
class PlanLimitReachedException extends InvalidArgumentException
{
}
