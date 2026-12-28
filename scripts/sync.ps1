param(
    [string]$Message = "",
    [switch]$Watch,
    [int]$DebounceSeconds = 5
)

$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

$PreviewUrl = "https://michalmotor123.github.io/SALON-KALENDARZ/"

function Invoke-GitSync {
    param([string]$CommitMessage = "")

    $status = git status --porcelain
    if (-not $status) {
        Write-Host "[sync] Brak zmian do wyslania." -ForegroundColor DarkGray
        return
    }

    if ([string]::IsNullOrWhiteSpace($CommitMessage)) {
        $CommitMessage = "Auto-sync: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
    }

    Write-Host "[sync] Dodawanie zmian..." -ForegroundColor Cyan
    git add -A
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[sync] Blad podczas git add." -ForegroundColor Red
        return
    }

    Write-Host "[sync] Commit: $CommitMessage" -ForegroundColor Cyan
    git commit -m $CommitMessage
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[sync] Blad podczas git commit." -ForegroundColor Red
        return
    }

    Write-Host "[sync] Wysylanie na GitHub (origin main)..." -ForegroundColor Cyan
    git push origin main
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[sync] Gotowe! GitHub Actions zbuduje strone pod linkiem:" -ForegroundColor Green
        Write-Host "       $PreviewUrl" -ForegroundColor Green
    } else {
        Write-Host "[sync] Blad podczas git push." -ForegroundColor Red
    }
}

if (-not $Watch) {
    Invoke-GitSync -CommitMessage $Message
    exit $LASTEXITCODE
}

Write-Host "[sync:watch] Uruchomiono automatyczne wysylanie zmian na GitHub." -ForegroundColor Yellow
Write-Host "[sync:watch] Katalog: $RepoRoot" -ForegroundColor DarkGray
Write-Host "[sync:watch] Opoznienie po zapisie: ${DebounceSeconds}s. Nacisnij Ctrl+C, aby zatrzymac." -ForegroundColor DarkGray

# Wyslij ewentualne zalegle zmiany na starcie
Invoke-GitSync -CommitMessage $Message

$watcher = New-Object System.IO.FileSystemWatcher
$watcher.Path = $RepoRoot
$watcher.IncludeSubdirectories = $true
$watcher.NotifyFilter = [System.IO.NotifyFilters]'FileName, LastWrite, DirectoryName'
$watcher.EnableRaisingEvents = $true

$script:hasPendingChanges = $false
$script:lastChangeTime = Get-Date

$onChange = {
    $path = $Event.SourceEventArgs.FullPath
    if ($path -match '\\(\.git|node_modules|dist)(\\|$)') {
        return
    }
    $script:hasPendingChanges = $true
    $script:lastChangeTime = Get-Date
}

$handlers = @(
    Register-ObjectEvent $watcher Changed -Action $onChange
    Register-ObjectEvent $watcher Created -Action $onChange
    Register-ObjectEvent $watcher Deleted -Action $onChange
    Register-ObjectEvent $watcher Renamed -Action $onChange
)

try {
    while ($true) {
        Start-Sleep -Seconds 1
        if ($script:hasPendingChanges) {
            $elapsed = ((Get-Date) - $script:lastChangeTime).TotalSeconds
            if ($elapsed -ge $DebounceSeconds) {
                $script:hasPendingChanges = $false
                Invoke-GitSync
            }
        }
    }
} finally {
    foreach ($h in $handlers) {
        Unregister-Event -SubscriptionId $h.Id -ErrorAction SilentlyContinue
        Remove-Job -Id $h.Id -Force -ErrorAction SilentlyContinue
    }
    $watcher.Dispose()
    Write-Host "`n[sync:watch] Zatrzymano." -ForegroundColor Yellow
}
