package app.kupa.mybank;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** Hands back one picture in a ClipData and nothing in getData(), as Samsung's gallery does after "Done" */
public class TestPick extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Intent i = new Intent().addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri("", Uri.parse("content://app.kupa.mybank.test/r.jpg")));
        setResult(RESULT_OK, i);
        finish();
    }
}
