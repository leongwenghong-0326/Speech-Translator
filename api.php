<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

const STORAGE_DIR = __DIR__ . DIRECTORY_SEPARATOR . 'storage';
const CONFIG_FILE = STORAGE_DIR . DIRECTORY_SEPARATOR . 'config.json';

const DEFAULT_PRIMARY_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

/**
 * Ensure storage directory and default config exist.
 */
function ensureStorage(): void
{
    if (!is_dir(STORAGE_DIR)) {
        mkdir(STORAGE_DIR, 0750, true);
    }

    $htaccessPath = STORAGE_DIR . DIRECTORY_SEPARATOR . '.htaccess';
    if (!file_exists($htaccessPath)) {
        file_put_contents($htaccessPath, "Require all denied\n");
    }
}

/**
 * Load saved settings from local JSON file.
 *
 * @return array{apiKey: string, primaryModel: string, fallbackModel: string}
 */
function loadConfig(): array
{
    ensureStorage();

    $defaults = [
        'apiKey' => '',
        'primaryModel' => DEFAULT_PRIMARY_MODEL,
        'fallbackModel' => DEFAULT_FALLBACK_MODEL,
    ];

    if (!file_exists(CONFIG_FILE)) {
        return $defaults;
    }

    $raw = file_get_contents(CONFIG_FILE);
    if ($raw === false) {
        return $defaults;
    }

    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        return $defaults;
    }

    return [
        'apiKey' => is_string($decoded['apiKey'] ?? null) ? trim($decoded['apiKey']) : '',
        'primaryModel' => sanitizeModel($decoded['primaryModel'] ?? DEFAULT_PRIMARY_MODEL, DEFAULT_PRIMARY_MODEL),
        'fallbackModel' => sanitizeModel($decoded['fallbackModel'] ?? DEFAULT_FALLBACK_MODEL, DEFAULT_FALLBACK_MODEL),
    ];
}

/**
 * Save settings to local JSON file.
 *
 * @param array{apiKey: string, primaryModel: string, fallbackModel: string} $config
 */
function saveConfig(array $config): bool
{
    ensureStorage();
    $json = json_encode($config, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        return false;
    }
    return file_put_contents(CONFIG_FILE, $json, LOCK_EX) !== false;
}

/**
 * Sanitize Gemini model identifier.
 */
function sanitizeModel(mixed $value, string $default): string
{
    if (!is_string($value)) {
        return $default;
    }
    $trimmed = trim($value);
    if ($trimmed === '' || !preg_match('/^[a-zA-Z0-9._-]+$/', $trimmed)) {
        return $default;
    }
    return $trimmed;
}

/**
 * Mask API key for safe display in the UI.
 */
function maskApiKey(string $key): string
{
    $len = strlen($key);
    if ($len === 0) {
        return '';
    }
    if ($len <= 8) {
        return str_repeat('*', $len);
    }
    return substr($key, 0, 4) . str_repeat('*', min(10, $len - 7)) . substr($key, -3);
}

/**
 * Send JSON response and exit.
 */
function respond(array $payload, int $statusCode = 200): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Read JSON body from POST request.
 */
function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * Execute a generateContent call against the Gemini REST API.
 *
 * @return array{ok: bool, text?: string, error?: string, httpCode: int, latencyMs: int}
 */
function callGemini(string $apiKey, string $model, string $systemInstruction, string $userPrompt, float $temperature = 0.2): array
{
    $endpoint = sprintf(
        'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent',
        rawurlencode($model)
    );

    $body = [
        'system_instruction' => [
            'parts' => [
                ['text' => $systemInstruction],
            ],
        ],
        'contents' => [
            [
                'role' => 'user',
                'parts' => [
                    ['text' => $userPrompt],
                ],
            ],
        ],
        'generationConfig' => [
            'temperature' => $temperature,
        ],
    ];

    $jsonPayload = json_encode($body, JSON_UNESCAPED_UNICODE);
    $start = microtime(true);

    $runRequest = function (?string $caInfo = null) use ($endpoint, $apiKey, $jsonPayload): array {
        $ch = curl_init($endpoint);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'x-goog-api-key: ' . $apiKey,
            ],
            CURLOPT_POSTFIELDS => $jsonPayload,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => 30,
        ]);

        if ($caInfo !== null && file_exists($caInfo)) {
            curl_setopt($ch, CURLOPT_CAINFO, $caInfo);
        }

        $response = curl_exec($ch);
        $curlErrno = curl_errno($ch);
        $curlError = curl_error($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        return [$response, $curlErrno, $curlError, $httpCode];
    };

    [$response, $curlErrno, $curlError, $httpCode] = $runRequest();

    // Retry with XAMPP's bundled CA store if local PHP lacks default CA configuration.
    if ($curlErrno === CURLE_SSL_CACERT || $curlErrno === 77) {
        $caCandidates = [
            'C:\\xampp\\apache\\bin\\curl-ca-bundle.crt',
            'C:\\xampp\\php\\extras\\ssl\\cacert.pem',
        ];
        foreach ($caCandidates as $candidate) {
            if (file_exists($candidate)) {
                [$response, $curlErrno, $curlError, $httpCode] = $runRequest($candidate);
                if ($curlErrno === 0) {
                    break;
                }
            }
        }
    }

    $latencyMs = (int) round((microtime(true) - $start) * 1000);

    if ($curlErrno !== 0 || $response === false) {
        return [
            'ok' => false,
            'error' => 'Network error contacting Gemini API: ' . ($curlError ?: 'Unknown cURL error'),
            'httpCode' => 0,
            'latencyMs' => $latencyMs,
        ];
    }

    $data = json_decode($response, true);
    if ($httpCode < 200 || $httpCode >= 300) {
        $apiMessage = $data['error']['message'] ?? ('Gemini API returned HTTP ' . $httpCode);
        return [
            'ok' => false,
            'error' => $apiMessage,
            'httpCode' => $httpCode,
            'latencyMs' => $latencyMs,
        ];
    }

    $parts = $data['candidates'][0]['content']['parts'] ?? [];
    $textSegments = [];
    foreach ($parts as $part) {
        if (isset($part['text']) && is_string($part['text'])) {
            $textSegments[] = $part['text'];
        }
    }

    $translatedText = trim(implode('', $textSegments));
    if ($translatedText === '') {
        return [
            'ok' => false,
            'error' => 'Gemini API returned an empty response.',
            'httpCode' => $httpCode,
            'latencyMs' => $latencyMs,
        ];
    }

    return [
        'ok' => true,
        'text' => $translatedText,
        'httpCode' => $httpCode,
        'latencyMs' => $latencyMs,
    ];
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($action === 'settings' && $method === 'GET') {
    $config = loadConfig();
    respond([
        'ok' => true,
        'hasKey' => $config['apiKey'] !== '',
        'maskedKey' => maskApiKey($config['apiKey']),
        'primaryModel' => $config['primaryModel'],
        'fallbackModel' => $config['fallbackModel'],
    ]);
}

if ($action === 'settings' && $method === 'POST') {
    $body = readJsonBody();
    $current = loadConfig();

    $incomingKey = isset($body['apiKey']) && is_string($body['apiKey']) ? trim($body['apiKey']) : '';
    $apiKey = $incomingKey !== '' ? $incomingKey : $current['apiKey'];

    $primaryModel = sanitizeModel($body['primaryModel'] ?? $current['primaryModel'], DEFAULT_PRIMARY_MODEL);
    $fallbackModel = sanitizeModel($body['fallbackModel'] ?? $current['fallbackModel'], DEFAULT_FALLBACK_MODEL);

    $updated = [
        'apiKey' => $apiKey,
        'primaryModel' => $primaryModel,
        'fallbackModel' => $fallbackModel,
    ];

    if (!saveConfig($updated)) {
        respond(['ok' => false, 'error' => 'Failed to save configuration file.'], 500);
    }

    respond([
        'ok' => true,
        'hasKey' => $updated['apiKey'] !== '',
        'maskedKey' => maskApiKey($updated['apiKey']),
        'primaryModel' => $updated['primaryModel'],
        'fallbackModel' => $updated['fallbackModel'],
    ]);
}

if ($action === 'test' && $method === 'POST') {
    $body = readJsonBody();
    $config = loadConfig();

    $incomingKey = isset($body['apiKey']) && is_string($body['apiKey']) ? trim($body['apiKey']) : '';
    $apiKey = $incomingKey !== '' ? $incomingKey : $config['apiKey'];
    $model = sanitizeModel($body['primaryModel'] ?? $config['primaryModel'], DEFAULT_PRIMARY_MODEL);

    if ($apiKey === '') {
        respond([
            'ok' => false,
            'error' => 'Please enter a Google Gemini API key first.',
        ], 400);
    }

    $result = callGemini(
        $apiKey,
        $model,
        'You are a connectivity probe. Reply with the single word OK.',
        'Ping',
        0.0
    );

    if (!$result['ok']) {
        respond([
            'ok' => false,
            'model' => $model,
            'latencyMs' => $result['latencyMs'],
            'error' => $result['error'] ?? 'Connection test failed.',
        ], 400);
    }

    respond([
        'ok' => true,
        'model' => $model,
        'latencyMs' => $result['latencyMs'],
        'message' => sprintf('Connected to %s (%d ms)', $model, $result['latencyMs']),
    ]);
}

if ($action === 'translate' && $method === 'POST') {
    $body = readJsonBody();
    $config = loadConfig();

    $text = isset($body['text']) && is_string($body['text']) ? trim($body['text']) : '';
    $sourceLang = isset($body['sourceLang']) && is_string($body['sourceLang']) ? trim($body['sourceLang']) : '';
    $targetLang = isset($body['targetLang']) && is_string($body['targetLang']) ? trim($body['targetLang']) : '';

    if ($text === '') {
        respond(['ok' => false, 'error' => 'Text to translate cannot be empty.'], 400);
    }
    if ($sourceLang === '' || $targetLang === '') {
        respond(['ok' => false, 'error' => 'Source and target languages are required.'], 400);
    }
    if ($config['apiKey'] === '') {
        respond([
            'ok' => false,
            'code' => 'MISSING_API_KEY',
            'error' => 'Google Gemini API key is not configured. Open Settings to add your API key.',
        ], 400);
    }

    $systemInstruction = implode(' ', [
        'You are a real-time conversational speech translator.',
        'Translate the user message accurately and naturally into the requested target language.',
        'Output ONLY the translated text without explanations, notes, romanization, or surrounding quotes.',
        'Preserve the original tone, politeness, and punctuation appropriate for spoken conversation.',
    ]);

    $prompt = sprintf(
        "Source language: %s\nTarget language: %s\nMessage:\n%s",
        $sourceLang,
        $targetLang,
        $text
    );

    $primaryModel = $config['primaryModel'];
    $fallbackModel = $config['fallbackModel'];

    $primaryResult = callGemini($config['apiKey'], $primaryModel, $systemInstruction, $prompt, 0.2);

    if ($primaryResult['ok']) {
        respond([
            'ok' => true,
            'translation' => $primaryResult['text'],
            'model' => $primaryModel,
            'usedFallback' => false,
            'latencyMs' => $primaryResult['latencyMs'],
        ]);
    }

    if ($fallbackModel !== '' && $fallbackModel !== $primaryModel) {
        $fallbackResult = callGemini($config['apiKey'], $fallbackModel, $systemInstruction, $prompt, 0.2);
        if ($fallbackResult['ok']) {
            respond([
                'ok' => true,
                'translation' => $fallbackResult['text'],
                'model' => $fallbackModel,
                'usedFallback' => true,
                'primaryError' => $primaryResult['error'] ?? 'Primary model failed',
                'latencyMs' => $fallbackResult['latencyMs'],
            ]);
        }

        respond([
            'ok' => false,
            'error' => sprintf(
                'Primary (%s) and Fallback (%s) models both failed. Last error: %s',
                $primaryModel,
                $fallbackModel,
                $fallbackResult['error'] ?? 'Unknown error'
            ),
        ], 502);
    }

    respond([
        'ok' => false,
        'error' => $primaryResult['error'] ?? 'Translation request failed.',
    ], 502);
}

respond(['ok' => false, 'error' => 'Invalid API action.'], 404);
