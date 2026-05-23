@echo off
REM ============================================
REM Upload mobile version to FTP
REM Only uploads mobile files — does NOT touch main project
REM ============================================

set FTP_HOST=ftpupload.net
set FTP_USER=TU_USUARIO_FTP
set FTP_PASS=TU_PASSWORD_FTP
set REMOTE_DIR=/htdocs/mobile

echo [1/6] Creating remote directories...
curl -s --ftp-create-dirs -u "%FTP_USER%:%FTP_PASS%" "ftp://%FTP_HOST%%REMOTE_DIR%/css/" -Q "MKD %REMOTE_DIR%" -Q "MKD %REMOTE_DIR%/css" -Q "MKD %REMOTE_DIR%/js" 2>nul

echo [2/6] Uploading mobile.html...
curl -s -T "mobile.html" -u "%FTP_USER%:%FTP_PASS%" "ftp://%FTP_HOST%%REMOTE_DIR%/mobile.html"

echo [3/6] Uploading css/mobile.css...
curl -s -T "css\mobile.css" -u "%FTP_USER%:%FTP_PASS%" "ftp://%FTP_HOST%%REMOTE_DIR%/css/mobile.css"

echo [4/6] Uploading js/mobile-app.js...
curl -s -T "js\mobile-app.js" -u "%FTP_USER%:%FTP_PASS%" "ftp://%FTP_HOST%%REMOTE_DIR%/js/mobile-app.js"

echo [5/7] Uploading js/inventory-data.js (shared dependency)...
curl -s -T "js\inventory-data.js" -u "%FTP_USER%:%FTP_PASS%" "ftp://%FTP_HOST%%REMOTE_DIR%/js/inventory-data.js"

echo [6/7] Uploading js/xlsx.full.min.js (shared dependency)...
curl -s -T "js\xlsx.full.min.js" -u "%FTP_USER%:%FTP_PASS%" "ftp://%FTP_HOST%%REMOTE_DIR%/js/xlsx.full.min.js"

echo [7/7] Uploading js/html5-qrcode.min.js (camera dependency)...
curl -s -T "js\html5-qrcode.min.js" -u "%FTP_USER%:%FTP_PASS%" "ftp://%FTP_HOST%%REMOTE_DIR%/js/html5-qrcode.min.js"

echo.
echo ============================================
echo DONE! Mobile app uploaded to:
echo   https://if0-41118070.infinityfreeapp.com/mobile/mobile.html
echo ============================================
pause
