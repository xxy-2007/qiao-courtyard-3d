@echo off
chcp 65001 >nul
set "QIAO_IDE_CLI=C:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat"
if not exist "%QIAO_IDE_CLI%" (
 echo 请打开微信开发者工具，选择导入项目，目录选到本文件夹，类型选择小程序。
 pause
 exit /b 1
)
call "%QIAO_IDE_CLI%" open --project "%~dp0."
if errorlevel 1 pause
