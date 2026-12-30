# opens the app on an emulator and tries what only the phone app has
mkdir -p screens
gone() { [ "$(timeout 20 adb get-state 2>/dev/null | tr -d '\r')" = device ] || { echo 'FAIL the emulator itself stopped'; exit 3; }; }
P=app.kupa.mybank
again() { for i in 1 2 3 4 5 6; do timeout 60 "$@" && return 0; sleep 5; done; return 1; }
shot() { timeout 25 adb shell screencap -p /sdcard/s.png && timeout 25 adb pull /sdcard/s.png screens/$1.png || echo "no picture $1"; }
timeout 20 adb shell settings put global hide_error_dialogs 1
sleep 20
again adb install -r android/app/build/outputs/apk/debug/app-debug.apk
again adb shell am start -W -n $P/.MainActivity
sleep 20; shot 1-first-open
gone
timeout 20 adb shell pm grant $P android.permission.POST_NOTIFICATIONS
timeout 20 adb shell input keyevent BACK; sleep 2
again adb shell am start -W -n $P/.MainActivity; sleep 8
gone; PID=$(again adb shell pidof $P | tr -d '\r'); echo "pid $PID"
again adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
npm i --no-save --silent ws@8.18.0
R=0; timeout 150 node android/check.js || R=1
shot 2-home; gone
# a receipt shared from another app: a picture and a PDF
again adb push android/check-receipt.jpg /sdcard/Download/r.jpg; again adb push android/check-receipt.pdf /sdcard/Download/r.pdf
for F in jpg pdf; do timeout 20 adb shell content call --uri content://media --method scan_file --arg /sdcard/Download/r.$F >/dev/null 2>&1 || timeout 20 adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/r.$F >/dev/null; done; sleep 4
for F in "jpg image/jpeg" "pdf application/pdf"; do set -- $F
  ID=$(timeout 20 adb shell "content query --uri content://media/external/file --projection _id --where \"_display_name='r.$1'\"" | grep -o '_id=[0-9]*' | head -1 | cut -d= -f2); echo "$1 is $ID"
  timeout 30 adb shell am start -W -a android.intent.action.SEND -t $2 -d content://media/external/file/$ID --eu android.intent.extra.STREAM content://media/external/file/$ID --grant-read-uri-permission -n $P/.MainActivity | tail -2
  timeout 100 node android/check.js receipt $1 || R=1; shot receipt-$1
done
timeout 20 adb shell input keyevent HOME
sleep 75
timeout 20 adb shell dumpsys notification --noredact | grep -q "בדיקת תזכורת" && echo "PASS reminder shown while in the background" || { echo "FAIL no reminder"; R=1; }
timeout 20 adb shell cmd statusbar expand-notifications; sleep 3; shot 3-reminder
timeout 20 adb logcat -d | grep -E "AndroidRuntime|Uncaught" | tail -20
[ -n "$PID" ] && [ "$(again adb shell pidof $P | tr -d '\r')" = "$PID" ] && echo "PASS still running" || { echo "FAIL the app closed"; R=1; }
exit $R
