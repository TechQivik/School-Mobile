import { Injectable, inject } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';

@Injectable({ providedIn: 'root' })
export class UiService {
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  async toast(message: string, color: 'success' | 'danger' | 'medium' = 'medium') {
    // Top of the screen, so a message never covers the + button or the Save button at the bottom.
    const t = await this.toastCtrl.create({ message, color, duration: 2200, position: 'top', buttons: [{ icon: 'close-outline', role: 'cancel' }] });
    await t.present();
  }

  error(e: unknown) {
    return this.toast(e instanceof Error ? e.message : 'Something went wrong.', 'danger');
  }

  async confirm(header: string, message: string, okText = 'OK'): Promise<boolean> {
    const a = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: okText, role: 'confirm' },
      ],
    });
    await a.present();
    return (await a.onDidDismiss()).role === 'confirm';
  }

  async prompt(header: string, placeholder: string, message?: string): Promise<string | null> {
    const a = await this.alertCtrl.create({
      header,
      message,
      inputs: [{ name: 'value', placeholder }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'OK', role: 'confirm' },
      ],
    });
    await a.present();
    const r = await a.onDidDismiss();
    return r.role === 'confirm' ? (r.data?.values?.value ?? '').trim() || null : null;
  }
}
