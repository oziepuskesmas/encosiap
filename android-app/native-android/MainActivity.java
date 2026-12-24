package id.web.enco.ckg;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(EncoNativePlugin.class);
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null) {
                    bridge.eval("window.dispatchEvent(new CustomEvent('enco-android-back'));", null);
                }
            }
        });
        dispatchNotifIntent(getIntent());
    }

    @Override
    public void onResume() {
        super.onResume();
        EncoBackgroundService.suppressAutoStartOnLeave = false;
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (!EncoBackgroundService.suppressAutoStartOnLeave && !EncoBackgroundService.isServiceRunning) {
            try {
                Intent svcIntent = new Intent(this, EncoBackgroundService.class);
                svcIntent.setAction(EncoBackgroundService.ACTION_START);
                svcIntent.putExtra(EncoBackgroundService.EXTRA_TITLE, "ENCO Berjalan di Background");
                svcIntent.putExtra(EncoBackgroundService.EXTRA_TEXT, "Siap melanjutkan entry di latar belakang");
                ContextCompat.startForegroundService(this, svcIntent);
                EncoBackgroundService.isServiceRunning = true;
            } catch (Exception ignored) {}
        }
        if (bridge != null) {
            bridge.eval("window.dispatchEvent(new CustomEvent('enco-android-user-leave'));", null);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        dispatchNotifIntent(intent);
    }

    private void dispatchNotifIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra("enco_open_notifications", false) && bridge != null) {
            bridge.eval("setTimeout(function(){ window.__encoOpenNotificationsModal && window.__encoOpenNotificationsModal(); }, 450);", null);
        }
    }
}
