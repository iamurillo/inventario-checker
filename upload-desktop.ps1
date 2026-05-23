# ============================================
# Upload Inventory Checker Desktop to FTP
# ============================================

$ftpHost = "ftpupload.net"
$ftpUser = "TU_USUARIO_FTP"
$ftpPass = "TU_PASSWORD_FTP"
$remoteBase = "ftp://${ftpHost}/htdocs"

$files = @(
    @{ Local = "index.html";           Remote = "$remoteBase/index.php" },
    @{ Local = "css\styles.css";       Remote = "$remoteBase/css/styles.css" },
    @{ Local = "js\app.js";            Remote = "$remoteBase/js/app.js" },
    @{ Local = "js\inventory-data.js"; Remote = "$remoteBase/js/inventory-data.js" },
    @{ Local = "js\scanner.js";        Remote = "$remoteBase/js/scanner.js" },
    @{ Local = "js\xlsx.full.min.js";  Remote = "$remoteBase/js/xlsx.full.min.js" }
)

Write-Host "Uploading Desktop Version..." -ForegroundColor Cyan

foreach ($f in $files) {
    $localPath = $f.Local
    $remotePath = $f.Remote
    if (Test-Path $localPath) {
        Write-Host "Uploading $localPath..." -ForegroundColor Yellow
        curl -s --ftp-create-dirs -u "${ftpUser}:${ftpPass}" -T "$localPath" "$remotePath"
        if ($LASTEXITCODE -eq 0) {
            Write-Host "  OK" -ForegroundColor Green
        } else {
            Write-Host "  FAILED" -ForegroundColor Red
        }
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "Desktop app updated! Open on your browser:" -ForegroundColor Green
Write-Host "  https://if0-41118070.infinityfreeapp.com/" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Green
