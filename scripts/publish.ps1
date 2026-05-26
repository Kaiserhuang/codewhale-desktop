<#
.SYNOPSIS
  初始化 Git 仓库并发布 CodeWhale Desktop 到 GitHub。

.PARAMETER RepoName
  GitHub 仓库名称，默认自动取项目文件夹名。

.PARAMETER Visibility
  仓库可见性: public | private (默认 public)。

.PARAMETER CreateRelease
  是否创建初始 Release，默认 $false。

.PARAMETER ReleaseVersion
  初始 Release 版本号，默认 v0.1.0。
#>

param(
  [string]$RepoName = "",
  [string]$Visibility = "public",
  [switch]$CreateRelease = $false,
  [string]$ReleaseVersion = "v0.1.0"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Resolve-Path "$PSScriptRoot\.."
$RepoUrl = ""

Write-Host "CodeWhale Desktop -- GitHub Publish Tool" -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "Project: $ProjectRoot"
Write-Host ""

# ----- 1. Check gh CLI -----
Write-Host "[1/5] Checking GitHub CLI (gh)..." -ForegroundColor Yellow
$null = Get-Command gh -ErrorAction SilentlyContinue
if (-not $?) {
  Write-Host "[FAIL] Please install GitHub CLI: https://cli.github.com/" -ForegroundColor Red
  exit 1
}
$ghAuth = gh auth status 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Host "[FAIL] Not logged in. Run: gh auth login" -ForegroundColor Red
  exit 1
}
Write-Host "[OK] GitHub CLI ready" -ForegroundColor Green
Write-Host ""

# ----- 2. Init Git -----
Write-Host "[2/5] Initializing Git repository..." -ForegroundColor Yellow
Set-Location $ProjectRoot

if (-not (Test-Path ".git")) {
  git init
  Write-Host "  -> Git repo initialized" -ForegroundColor Green
} else {
  Write-Host "  -> Git repo exists" -ForegroundColor Gray
}

$remoteUrl = git remote get-url origin 2>$null
if ($remoteUrl) {
  Write-Host "  -> Remote origin: $remoteUrl" -ForegroundColor Gray
  $RepoUrl = $remoteUrl
} else {
  Write-Host "  -> No remote set" -ForegroundColor Gray
}
Write-Host ""

# ----- 3. Create GitHub Repo -----
if (-not $remoteUrl) {
  if (-not $RepoName) {
    $RepoName = Split-Path $ProjectRoot -Leaf
  }

  Write-Host "[3/5] Creating GitHub repository..." -ForegroundColor Yellow
  Write-Host "  Name: $RepoName"
  Write-Host "  Visibility: $Visibility"

  $ghCreate = gh repo create $RepoName "--$Visibility" --source=. --remote=origin --push 2>&1
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[FAIL] Repo creation failed:" -ForegroundColor Red
    Write-Host $ghCreate -ForegroundColor Red
    exit 1
  }
  Write-Host "[OK] Repository created" -ForegroundColor Green

  $owner = gh repo view --json ownerWithOwner --jq '.ownerWithOwner' 2>$null
  $RepoUrl = "https://github.com/$owner/$RepoName"

  Write-Host ""
  Write-Host "[4/5] Pushed via gh repo create" -ForegroundColor Green
} else {
  Write-Host "[3/5] Staging files..." -ForegroundColor Yellow
  git add -A
  $status = git status --porcelain
  if ($status) {
    $count = ($status -split "`n" | Measure-Object | Select-Object -ExpandProperty Count)
    Write-Host "  Staged $count change(s)" -ForegroundColor Gray
    Write-Host "[4/5] Committing..." -ForegroundColor Yellow
    git commit -m "Initial commit: CodeWhale Desktop v0.1.0"
    Write-Host "[OK] Commit done" -ForegroundColor Green

    Write-Host "[4/5] Pushing to GitHub..." -ForegroundColor Yellow
    git push -u origin main 2>$null
    if ($LASTEXITCODE -ne 0) {
      git push -u origin master 2>$null
    }
    Write-Host "[OK] Push done" -ForegroundColor Green
  } else {
    Write-Host "  No changes to commit" -ForegroundColor Gray
  }
}

Write-Host ""

# ----- 5. Create Release (optional) -----
if ($CreateRelease) {
  Write-Host "[5/5] Creating Release $ReleaseVersion ..." -ForegroundColor Yellow

  git tag $ReleaseVersion 2>$null
  git push origin $ReleaseVersion 2>$null

  # Build release notes
  $notesFile = Join-Path $env:TEMP "codewhale-release-$ReleaseVersion.md"
  # Use string concatenation to avoid PowerShell here-string encoding issues
  $notesContent = "## CodeWhale Desktop $ReleaseVersion`r`n`r`n"
  $notesContent += "Windows native AI agent desktop tool.`r`n`r`n"
  $notesContent += "### Features`r`n"
  $notesContent += "- AI Chat (DeepSeek)`r`n"
  $notesContent += "- File Browser`r`n"
  $notesContent += "- Tool System (read/write files, shell commands)`r`n"
  $notesContent += "- Settings Management`r`n"
  $notesContent += "- Task Management`r`n`r`n"
  $notesContent += "### Installation`r`n"
  $notesContent += '```' + "powershell`r`n"
  $notesContent += "npm install`r`n"
  $notesContent += "npm start`r`n"
  $notesContent += '```' + "`r`n"
  [System.IO.File]::WriteAllText($notesFile, $notesContent, [System.Text.Encoding]::UTF8)

  gh release create $ReleaseVersion --title "CodeWhale Desktop $ReleaseVersion" --notes-file $notesFile 2>&1

  if ($LASTEXITCODE -eq 0) {
    Write-Host "[OK] Release $ReleaseVersion created" -ForegroundColor Green
  } else {
    Write-Host "[WARN] Release creation failed, can create manually later" -ForegroundColor Yellow
  }
} else {
  Write-Host "[5/5] Skipping Release (use -CreateRelease to enable)" -ForegroundColor Gray
}

Write-Host ""
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "[DONE] Publish complete!" -ForegroundColor Green
if ($RepoUrl) {
  Write-Host "  Repo: $RepoUrl" -ForegroundColor Cyan
}
Write-Host "  Run: npm start" -ForegroundColor Gray
Write-Host "=========================================" -ForegroundColor Cyan
