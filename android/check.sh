# opens the app on an emulator and tries what only the phone app has
mkdir -p screens
P=app.kupa.mybank
again() { for i in 1 2 3 4 5 6; do timeout 60 "$@" && return 0; sleep 5; done; return 1; }
shot() { timeout 25 adb shell screencap -p /sdcard/s.png && timeout 25 adb pull /sdcard/s.png screens/$1.png || echo "no picture $1"; }
timeout 20 adb shell settings put global hide_error_dialogs 1
sleep 20
again adb install -r android/app/build/outputs/apk/debug/app-debug.apk
again adb shell am start -W -n $P/.MainActivity
sleep 20; shot 1-first-open
timeout 20 adb shell pm grant $P android.permission.POST_NOTIFICATIONS
timeout 20 adb shell input keyevent BACK; sleep 2
again adb shell am start -W -n $P/.MainActivity; sleep 8
PID=$(again adb shell pidof $P | tr -d '\r'); echo "pid $PID"
again adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
npm i --no-save --silent ws@8.18.0
R=0; timeout 150 node android/check.js || R=1
shot 2-home
timeout 20 adb shell input keyevent HOME
sleep 75
timeout 20 adb shell dumpsys notification --noredact | grep -q "בדיקת תזכורת" && echo "PASS reminder shown while in the background" || { echo "FAIL no reminder"; R=1; }
timeout 20 adb shell cmd statusbar expand-notifications; sleep 3; shot 3-reminder
timeout 20 adb logcat -d | grep -E "AndroidRuntime|Uncaught" | tail -20
[ "$(again adb shell pidof $P | tr -d '\r')" = "$PID" ] && echo "PASS still running" || { echo "FAIL the app closed"; R=1; }
exit $R
