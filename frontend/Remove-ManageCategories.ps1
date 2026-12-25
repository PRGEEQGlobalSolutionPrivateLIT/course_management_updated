$ErrorActionPreference = 'Stop'
if (!(Test-Path 'src/modules/course-management/all-courses/AllCourses.tsx')) { throw 'Run from frontend project root.' }
@('src/app/course-management/categories/page.tsx','src/modules/course-management/all-courses/CategoryWorkspace.module.css') | ForEach-Object { if (Test-Path -LiteralPath $_) { Remove-Item -LiteralPath $_ -Force } }
