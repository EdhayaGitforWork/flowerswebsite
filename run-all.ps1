# run-all.ps1
Write-Host "Starting Docker infrastructure..." -ForegroundColor Green
docker compose up -d
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to start Docker containers. Make sure Docker Desktop is running."
    exit $LASTEXITCODE
}

Write-Host "Building Maven backend projects..." -ForegroundColor Green
mvn clean install -DskipTests
if ($LASTEXITCODE -ne 0) {
    Write-Error "Maven build failed."
    exit $LASTEXITCODE
}

Write-Host "Starting Spring Boot services..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle='Order Service'; mvn spring-boot:run" -WorkingDirectory "order-service"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle='Payment Service'; mvn spring-boot:run" -WorkingDirectory "payment-service"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle='Product Service'; mvn spring-boot:run" -WorkingDirectory "product-service"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle='Notification Service'; mvn spring-boot:run" -WorkingDirectory "notification-service"

Write-Host "Starting Vite frontend website..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle='Frontend Website'; npm run dev" -WorkingDirectory "frontend-website"

Write-Host "All services have been started in separate windows." -ForegroundColor Cyan
