param([string]$DocumentName = 'ColorSense_系统原型设计_作业提交版.docx', [string]$PreviewName = 'Word排版预览.pdf')
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskDocPath = Join-Path $taskRoot $DocumentName
$taskPdfPath = Join-Path $PSScriptRoot $PreviewName
$taskWordApp = $null
$taskWordDoc = $null
try {
    $taskWordApp = New-Object -ComObject Word.Application
    $taskWordApp.Visible = $false
    $taskWordApp.DisplayAlerts = 0
    $taskWordDoc = $taskWordApp.Documents.Open($taskDocPath, $false, $true)
    $taskWordDoc.Repaginate()
    $taskWordDoc.ExportAsFixedFormat($taskPdfPath, 17)
    $taskPageCount = $taskWordDoc.ComputeStatistics(2)
    Write-Output "Word rendered pages: $taskPageCount"
    $taskHeadingPages = @()
    foreach ($taskParagraph in $taskWordDoc.Paragraphs) {
        if ($taskParagraph.OutlineLevel -lt 4) {
            $taskText = $taskParagraph.Range.Text.Trim()
            if ($taskText) {
                $taskPageNo = $taskParagraph.Range.Information(3)
                Write-Output "$taskPageNo : $taskText"
                $taskHeadingPages += @{ page=$taskPageNo; heading=$taskText }
            }
        }
    }
    $taskHeadingPages | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'actual-heading-pages.json') -Encoding utf8
    Write-Output "PDF: $taskPdfPath"
} finally {
    if ($null -ne $taskWordDoc) { $taskWordDoc.Close(0) }
    if ($null -ne $taskWordApp) { $taskWordApp.Quit(0) }
    if ($null -ne $taskWordDoc) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($taskWordDoc) }
    if ($null -ne $taskWordApp) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($taskWordApp) }
}
