# Auditoria local do índice Git. Não consulta a rede, lê credenciais ou inicia a aplicação.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$issues = [Collections.Generic.List[string]]::new()
function Register-Check([bool]$ok, [string]$label) {
  if ($ok) { "OK  $label" }
  else { $issues.Add($label); "PENDENTE  $label" }
}
function Get-GitLines([string[]]$arguments) {
  $lines = @(git --no-optional-locks -c core.fsmonitor=false @arguments)
  if ($LASTEXITCODE) { throw 'Falha de leitura do Git' }
  $lines
}

$paths = @(Get-GitLines @('ls-files'))
$required = @('Gemfile','Procfile','config.ru','config/routes.rb','config/puma.rb','config/storage.yml',
  'config/database.yml','config/sidekiq.yml','bin/rails','app/controllers/api/products_controller.rb')
Register-Check (@($required | Where-Object {$_ -notin $paths}).Count -eq 0) 'Arquivos essenciais no índice'
$unsafe = @($paths | Where-Object { $_ -match '(^|/)(\.env|test-data/|dist/|drizzle/|imports/|storage/|backups/|\.openai/|credentials|master\.key)|\.(zip|sql|json|pem|key|dump|p12|csv|xlsx|pdf|docx|webp|png|jpg|sqlite3?)$' })
Register-Check ($unsafe.Count -eq 0) 'Sem caminhos de dados e credenciais no índice'
$flagged = @()
foreach ($path in $paths) {
  $lines = @(Get-GitLines @('show',":$path"))
  # Não imprimir conteúdo quando um padrão for encontrado.
  if ($lines -match '(?i)-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|(?:mysql2?|postgres(?:ql)?|rediss?)://[^/\s]+:[^/\s]+@|(?:AKIA|ASIA)[0-9A-Z]{16}|gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{20,}|[A-Za-z0-9+/]{150,}|[a-z0-9._+-]+@(?!example\.invalid)[\w.-]+\.[a-z]{2,}') {
    $flagged += $path
  }
}
Register-Check ($flagged.Count -eq 0) 'Sem padrões comuns de segredo, e-mail real ou anexo em base64'
if ($flagged.Count) { $flagged | ForEach-Object { "Revisar caminho: $_" } }
git --no-optional-locks -c core.fsmonitor=false diff --cached --check
Register-Check ($LASTEXITCODE -eq 0) 'Diff sem erros de espaço ou marcadores de conflito'
git merge-base --is-ancestor origin/main HEAD
Register-Check ($LASTEXITCODE -eq 0) 'Histórico local parte de origin/main em cache'
$destinations = @(Get-GitLines @('remote','get-url','--push','--all','origin'))
Register-Check ($destinations.Count -eq 1 -and $destinations[0] -match '^https://github\.com/flameroxx/chase-r-and-d(?:\.git)?/?$') 'Destino Git local esperado'
$hook = Get-GitLines @('rev-parse','--git-path','hooks/pre-push')
Register-Check (!(Test-Path -LiteralPath $hook)) 'Sem hook local pre-push'
$manual = '.github/workflows/verify.yml'
$others = @($paths | Where-Object { $_ -ne $manual -and $_ -match '^\.github/workflows/|^\.circleci/|^Jenkinsfile|^\.gitlab-ci' })
$workflow = (Get-GitLines @('show',":$manual")) -join "`n"
Register-Check ($others.Count -eq 0 -and $workflow -match '(?m)^on:\n  workflow_dispatch:\n\npermissions:\n  contents: read\n' -and $workflow -notmatch '(?m)^\s*(push|pull_request|schedule|workflow_run|repository_dispatch):') 'Somente verificações manuais de leitura'
Register-Check ((Get-GitLines @('ls-files','--stage','bin/rails')) -match '^100755 ') 'Permissão executável do bin/rails'
Register-Check ('Gemfile.lock' -in $paths) 'Lockfile próprio no índice'
# Este diagnóstico descreve o host. O teste Linux pode ser feito no Docker ou runner do GitHub.
foreach ($command in @('ruby','bundle')) {
  if (!(Get-Command $command -ErrorAction SilentlyContinue)) { "INFO  $command ausente no host. Validar em Linux." }
}
"Arquivos no índice: $($paths.Count). Pendências locais: $($issues.Count)."
'Esta checagem não valida integrações externas, execução do Rails ou autorização de publicação.'
if ($issues.Count) { exit 1 }
