package com.plume.french;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.widget.Toast;

/** Recoit le resultat de l'installation de la mise a jour et l'affiche a l'utilisateur. */
public class InstallReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        int statut = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (statut == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirmation = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirmation != null) {
                confirmation.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(confirmation);
                return;
            }
        }
        String message;
        if (statut == PackageInstaller.STATUS_SUCCESS) {
            message = "Plume a été mis à jour.";
        } else {
            message = "Mise à jour non installée.";
        }
        Toast.makeText(context, message, Toast.LENGTH_LONG).show();
    }
}
