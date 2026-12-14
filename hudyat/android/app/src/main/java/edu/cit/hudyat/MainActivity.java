package edu.cit.hudyat;

import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Android 15+ (API 35+) always draws apps edge-to-edge. Enabling it explicitly
        // gives Android 7-14 the same layout, so one set of safe-area CSS works everywhere.
        // Status bar: light icons over the HUDYAT Navy header.
        // Navigation bar: dark icons over the white bottom tab bar.
        // Capacitor's SystemBars plugin (configured in capacitor.config.json) keeps these
        // styles across configuration changes and feeds the insets to the WebView as CSS.
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        );
    }
}
