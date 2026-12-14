@echo off
setlocal
set "REACT_NATIVE_PACKAGER_HOSTNAME="
for /f "delims=" %%I in ('tailscale ip -4 ^|^| echo FAILED') do set "REACT_NATIVE_PACKAGER_HOSTNAME=%%I"
if defined REACT_NATIVE_PACKAGER_HOSTNAME if not "%REACT_NATIVE_PACKAGER_HOSTNAME%"=="FAILED" goto :start

>&2 echo Connect to Tailscale before starting Metro.
exit /b 1

:start
npm.cmd start -- %*
