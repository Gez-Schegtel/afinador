package org.gezschegtel.afinador;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Permite apagar la pantalla cuando no hay audio activo (Spec 025 §2.2).
        registerPlugin(KeepScreenOnPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
