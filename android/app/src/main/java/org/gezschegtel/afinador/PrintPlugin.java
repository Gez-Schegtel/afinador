package org.gezschegtel.afinador;

import android.app.Activity;
import android.content.Context;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Plugin mínimo de impresión para abrir el diálogo del sistema («Guardar como PDF») desde
 * la WebView de Capacitor sin dependencias adicionales (Spec 030 §2.3).
 */
@CapacitorPlugin(name = "Print")
public class PrintPlugin extends Plugin {
    @PluginMethod
    public void print(PluginCall call) {
        String rawName = call.getString("jobName", "partitura");
        String jobName = (rawName == null || rawName.trim().isEmpty()) ? "partitura" : rawName.trim();
        Activity activity = getActivity();
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (activity == null || webView == null) {
            call.reject("Impresión del sistema no disponible");
            return;
        }
        activity.runOnUiThread(() -> {
            PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
            if (printManager == null) {
                call.reject("PrintManager no disponible");
                return;
            }
            try {
                PrintDocumentAdapter base = webView.createPrintDocumentAdapter(jobName);
                AtomicBoolean resolved = new AtomicBoolean(false);
                PrintDocumentAdapter delegate = new PrintDocumentAdapter() {
                    @Override
                    public void onStart() {
                        base.onStart();
                    }

                    @Override
                    public void onLayout(
                        PrintAttributes oldAttributes,
                        PrintAttributes newAttributes,
                        CancellationSignal cancellationSignal,
                        LayoutResultCallback callback,
                        Bundle extras
                    ) {
                        base.onLayout(oldAttributes, newAttributes, cancellationSignal, callback, extras);
                    }

                    @Override
                    public void onWrite(
                        PageRange[] pages,
                        ParcelFileDescriptor destination,
                        CancellationSignal cancellationSignal,
                        WriteResultCallback callback
                    ) {
                        base.onWrite(pages, destination, cancellationSignal, callback);
                    }

                    @Override
                    public void onFinish() {
                        base.onFinish();
                        if (resolved.compareAndSet(false, true)) {
                            call.resolve();
                        }
                    }
                };
                printManager.print(jobName, delegate, new PrintAttributes.Builder().build());
            } catch (RuntimeException err) {
                call.reject(err.getMessage() != null ? err.getMessage() : "Error al iniciar impresión");
            }
        });
    }
}
