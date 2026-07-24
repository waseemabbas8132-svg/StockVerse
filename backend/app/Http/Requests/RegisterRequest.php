<?php

namespace App\Http\Requests;

use App\Models\BlockedEmail;
use Illuminate\Foundation\Http\FormRequest;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => [
                'required', 'email', 'max:255', 'unique:users,email',
                function ($attribute, $value, $fail) {
                    if (BlockedEmail::where('email', strtolower($value))->exists()) {
                        $fail('This email was used on a previously deleted account and can\'t be used to create a new one. Contact '
                            . config('marketplace.admin_contact_email') . ' if you believe this is an error.');
                    }
                },
            ],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'role' => ['required', 'in:customer,contributor'],
        ];
    }

    public function messages(): array
    {
        return [
            'role.in' => 'The selected role is invalid.',
        ];
    }
}
