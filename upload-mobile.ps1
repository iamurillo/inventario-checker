# ============================================
# Upload Inventory Checker Mobile to FTP
# ONLY uploads mobile files — main project is untouched
# ============================================
# Run this from the inventory-checker directory:
#   cd c:\Users\israe\.gemini\antigravity\scratch\Inventario\inventory-checker
#   .\upload-mobile.ps1

$ftpHost = "ftpupload.net"
$ftpUser = "TU_USUARIO_FTP"
$ftpPass = "TU_PASSWORD_FTP"
$remoteBase = "ftp://${ftpHost}/htdocs/mobile"

$files = @(
    @{ Local = "mobile.html";          Remote = "$remoteBase/mobile.html" },
    @{ Local = "css\mobile.css";       Remote = "$remoteBase/css/mobile.css" },
    @{ Local = "js\mobile-app.js";     Remote = "$remoteBase/js/mobile-app.js" },
    @{ Local = "js\inventory-data.js"; Remote = "$remoteBase/js/inventory-data.js" },
    @{ Local = "js\html5-qrcode.min.js"; Remote = "$remoteBase/js/html5-qrcode.min.js" },
    @{ Local = "js\xlsx.full.min.js";  Remote = "$remoteBase/js/xlsx.full.min.js" }
)

# Create directories first
Write-Host "Creating remote directories..." -ForegroundColor Cyan
foreach ($dir in @("$remoteBase/", "$remoteBase/css/", "$remoteBase/js/")) {
    try {
        curl --ftp-create-dirs -s -u "${ftpUser}:${ftpPass}" "$dir" -o NUL 2>$null
    } catch {}
}

# Upload each file
foreach ($f in $files) {
    $localPath = $f.Local
    $remotePath = $f.Remote
    Write-Host "Uploading $localPath..." -ForegroundColor Yellow
    curl -s --ftp-create-dirs -u "${ftpUser}:${ftpPass}" -T "$localPath" "$remotePath"
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  OK" -ForegroundColor Green
    } else {
        Write-Host "  FAILED" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "Mobile app uploaded! Open on your phone:" -ForegroundColor Green
Write-Host "  https://if0-41118070.infinityfreeapp.com/mobile/mobile.html" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Green
