# Segarkan modul kripto SSI yang di-vendor dari build web ASIK.
#
# Kripto SSI memakai modul HPKE milik situs agar payload `/api/pkg/ssi/*`
# tetap sah. Bila Kemkes mengubah build, jalankan skrip ini dari akar repo:
#
#   pwsh -File tools/refresh-ssi-vendor.ps1
#
# Lalu uji ulang login dan satu panggilan API tanpa tab.

$ErrorActionPreference = "Stop"
$base = "https://sehatindonesiaku.kemkes.go.id"
$outDir = Join-Path $PSScriptRoot "..\src\vendor"
$hdr = @{ Origin = "chrome-extension://enco" }

function Get-Text($url) {
  (Invoke-WebRequest -Uri $url -UseBasicParsing -Headers $hdr -TimeoutSec 60).Content
}

# Ganti kemunculan ke-$n dari pola dengan nilai baru.
function Replace-Nth([string]$text, [string]$pattern, [int]$nth, [string]$value) {
  $seen = 0
  $current = $text
  $start = 0
  while ($true) {
    $m = [regex]::Match($current.Substring($start), $pattern)
    if (-not $m.Success) { break }
    $seen++
    if ($seen -eq $nth) {
      $abs = $start + $m.Index
      return $current.Substring(0, $abs) + $value + $current.Substring($abs + $m.Length)
    }
    $start += $m.Index + $m.Length
  }
  return $current
}

Write-Host "Mengambil daftar chunk dari $base ..."
$login = Get-Text "$base/auth/login"
$seeds = [regex]::Matches($login, '/_nuxt/[A-Za-z0-9_\-\.]+\.js') |
  ForEach-Object { $_.Value } | Sort-Object -Unique

# Chunk postFetch baru dimuat setelah hidrasi, jadi telusuri impor/peta dependensi
# dari chunk halaman login (maks. 2 tingkat, dibatasi agar tidak liar).
$fetchChunk = $null
$fetchText = $null
$coreChunk = $null
$visited = New-Object System.Collections.Generic.HashSet[string]
$queue = New-Object System.Collections.Generic.Queue[object]
foreach ($s in $seeds) { $queue.Enqueue(@{ path = $s; depth = 0 }) }

while ($queue.Count -gt 0 -and $visited.Count -lt 300) {
  $item = $queue.Dequeue()
  if (-not $visited.Add($item.path)) { continue }
  try { $text = Get-Text ($base + $item.path) } catch { continue }

  if ($text -match 'ENCRYPTED_PAYLOAD_REQUIRED') {
    # Modul pembungkus postFetch mengimpor modul inti sebagai `u` dari chunk lain.
    $m = [regex]::Match($text, 'import\{u as [A-Za-z_$]+\}from"\./([A-Za-z0-9_\-\.]+\.js)"')
    if ($m.Success) {
      $fetchChunk = $item.path
      $fetchText = $text
      $coreChunk = "/_nuxt/" + $m.Groups[1].Value
      break
    }
  }

  if ($item.depth -ge 2) { continue }
  foreach ($ref in [regex]::Matches($text, '"\./([A-Za-z0-9_\-\.]+\.js)"')) {
    $queue.Enqueue(@{ path = "/_nuxt/" + $ref.Groups[1].Value; depth = $item.depth + 1 })
  }
}

if (-not $fetchChunk) { throw "Chunk postFetch tidak ditemukan; struktur build mungkin berubah." }

Write-Host "postFetch : $fetchChunk"
Write-Host "inti kripto: $coreChunk"

$coreText = Get-Text ($base + $coreChunk)

# Impor runtime Nuxt -> shim; impor zod -> shim zod (urutan: #2 dulu, lalu #1).
$coreText = Replace-Nth $coreText 'from"\./[A-Za-z0-9_\-\.]+\.js"' 2 'from"./ssiShimZod.js"'
$coreText = Replace-Nth $coreText 'from"\./[A-Za-z0-9_\-\.]+\.js"' 1 'from"./ssiShim.js"'

# Impor shim + modul inti hasil salinan.
$coreFile = [System.IO.Path]::GetFileName($coreChunk)
$fetchText = $fetchText.Replace('from"./' + $coreFile + '"', 'from"./ssiCryptoCore.js"')
$fetchText = Replace-Nth $fetchText 'from"\./[A-Za-z0-9_\-\.]+\.js"' 1 'from"./ssiShim.js"'

Set-Content -Path (Join-Path $outDir "ssiCryptoCore.js") -Value $coreText -NoNewline
Set-Content -Path (Join-Path $outDir "ssiFetchCore.js") -Value $fetchText -NoNewline

Write-Host ""
Write-Host "Selesai. Periksa baris impor kedua berkas:"
Write-Host " - ssiCryptoCore.js harus mengimpor ./ssiShim.js lalu ./ssiShimZod.js"
Write-Host " - ssiFetchCore.js harus mengimpor ./ssiShim.js lalu ./ssiCryptoCore.js"
Write-Host "Bila huruf ekspor minified berubah (bw/a/u/bx/c/aS), sesuaikan alias di ssiShim.js."
