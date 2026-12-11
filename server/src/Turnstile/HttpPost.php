<?php

declare(strict_types=1);

namespace Scs\Contact\Turnstile;

/**
 * One HTTPS form POST with certificate checks on. cURL is tried first; if it
 * can't complete the request, PHP's stream wrapper is tried as well, because
 * the two find their certificate authorities differently (a Windows PHP with
 * no curl.cainfo fails in cURL and works through streams). Neither path ever
 * skips verification.
 */
final class HttpPost
{
    /**
     * @param array<string, string> $fields
     * @return string|null The response body, or null when the request failed
     */
    public static function send(string $url, array $fields, int $timeout): ?string
    {
        $payload = http_build_query($fields);

        return self::withCurl($url, $payload, $timeout) ?? self::withStreams($url, $payload, $timeout);
    }

    private static function withCurl(string $url, string $payload, int $timeout): ?string
    {
        if (!function_exists('curl_init')) {
            return null;
        }
        $curl = curl_init($url);
        if ($curl === false) {
            return null;
        }
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => $timeout,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        ]);
        $body = curl_exec($curl);

        return is_string($body) && $body !== '' ? $body : null;
    }

    private static function withStreams(string $url, string $payload, int $timeout): ?string
    {
        if (!filter_var(ini_get('allow_url_fopen'), FILTER_VALIDATE_BOOLEAN)) {
            return null;
        }
        $context = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
                'content' => $payload,
                'timeout' => $timeout,
                'follow_location' => 0,
                // Read the body of error replies too: Siteverify explains them in JSON
                'ignore_errors' => true,
            ],
            'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
        ]);
        $body = @file_get_contents($url, false, $context);

        return is_string($body) && $body !== '' ? $body : null;
    }
}
