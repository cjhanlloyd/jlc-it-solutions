// Gift note (saved in details) and the gift QR code: shared by the studio and the manage page's Gifts tab.
import { LIMITS } from '../../../shared/invitation-fields';
import { inputCls, labelCls } from '../kit';
import GiftQrField from './GiftQrField';

export default function GiftsFields({ note, onNote, qr, onQr, idPrefix = 'gifts' }: { note: string; onNote: (v: string) => void; qr: string | null; onQr: (v: string | null) => void; idPrefix?: string }) {
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={`${idPrefix}-note`} className={labelCls}>Gift note</label>
        <textarea id={`${idPrefix}-note`} rows={2} maxLength={LIMITS.giftsNote} className={inputCls} value={note} onChange={(e) => onNote(e.target.value)} placeholder="e.g. Your presence is the best gift" />
      </div>
      <GiftQrField value={qr} onChange={onQr} />
    </div>
  );
}
