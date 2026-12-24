param([string]$ApiBaseUrl)

$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $PSScriptRoot
Push-Location $projectDir
try {
    if ($ApiBaseUrl) { $env:EXPO_PUBLIC_API_BASE_URL = $ApiBaseUrl }
    if (-not $env:ANDROID_HOME) {
        if ($env:ANDROID_SDK_ROOT) {
            $env:ANDROID_HOME = $env:ANDROID_SDK_ROOT
        } else {
            $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android/Sdk'
        }
    }
    if (-not (Test-Path -LiteralPath $env:ANDROID_HOME)) {
        throw 'Android SDK not found. Set ANDROID_HOME to your Android SDK directory.'
    }
    $env:CI = '1'
    $env:NODE_ENV = 'production'
    & node node_modules/typescript/bin/tsc --noEmit
    if ($LASTEXITCODE -ne 0) { throw 'TypeScript check failed.' }
    & node node_modules/expo/bin/cli prebuild --platform android --no-install
    if ($LASTEXITCODE -ne 0) { throw 'Android prebuild failed.' }
    Push-Location android
    try {
        & .\gradlew.bat :app:assembleRelease --no-daemon --console=plain --max-workers=4 --build-cache
        if ($LASTEXITCODE -ne 0) { throw 'Android APK build failed.' }
    } finally { Pop-Location }
    $outputDir = Join-Path $projectDir 'dist/android'
    New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
    $apk = Join-Path $outputDir 'real-estate-crm.apk'
    Copy-Item -LiteralPath 'android/app/build/outputs/apk/release/app-release.apk' -Destination $apk -Force
    Write-Host "APK: $apk"
    Write-Host 'Internal testing build: uses the generated Android debug signing key.'
} finally { Pop-Location }
