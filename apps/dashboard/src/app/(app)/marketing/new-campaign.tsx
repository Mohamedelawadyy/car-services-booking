'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { describeAudience } from '@/lib/audience';
import type { Audience } from '@/lib/types';
import { Area, Check, Dialog, Field, Form, NumberField, Select, useToast } from '@/ui/kit';
import { useNames } from './names';

/** Saves a draft. Nothing goes to customers before someone sends it. */
export function NewCampaign({
  audience,
  onClose,
  onSaved,
}: {
  audience: Audience;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const names = useNames();
  const [offer, setOffer] = useState(false);
  const [repeats, setRepeats] = useState(false);
  const who = describeAudience(audience, names);
  return (
    <Dialog title="حملة جديدة" onClose={onClose} wide>
      <p>
        <b>هتروح لـ:</b> {who.length ? who.join('، ') : 'كل العملاء'}. اللي ما وافقش يستقبل عروض مش
        هيوصله حاجة.
      </p>
      <Form
        submit="حفظ كمسودة"
        onSubmit={async (fields) => {
          const titleAr = fields.text('titleAr');
          const bodyAr = fields.text('bodyAr');
          await api.post('/campaigns', {
            name: fields.text('name'),
            audience,
            titleAr,
            bodyAr,
            // Someone who reads the app in English still gets the message.
            titleEn: fields.text('titleEn') || titleAr,
            bodyEn: fields.text('bodyEn') || bodyAr,
            serviceId: fields.text('service') || null,
            offerPercent: offer ? fields.number('percent') : null,
            ...(offer ? { offerDays: fields.number('days') } : {}),
            repeats,
            ...(repeats ? { repeatDays: fields.number('repeatDays') } : {}),
            quietDays: fields.number('quietDays'),
          });
          toast('الحملة اتحفظت كمسودة. راجعها وابعتها.');
          onSaved();
        }}
      >
        <Field
          label="اسم الحملة (ليك بس)"
          name="name"
          placeholder="رجوع عملاء الشتا"
          minLength={2}
          required
        />
        <div className="row">
          <Field label="عنوان الرسالة" name="titleAr" minLength={2} maxLength={80} required />
          <Field
            label="العنوان بالإنجليزي (اختياري)"
            name="titleEn"
            className="ltr"
            maxLength={80}
          />
        </div>
        <div className="row">
          <Area label="الرسالة" name="bodyAr" minLength={2} maxLength={500} required />
          <Area label="الرسالة بالإنجليزي (اختياري)" name="bodyEn" maxLength={500} />
        </div>
        <Select
          label="الخدمة (الرسالة بتفتح حجزها على طول)"
          name="service"
          empty="أي خدمة"
          options={names.serviceList.map((s) => [s.id, s.nameAr])}
        />
        <Check
          label="معاها خصم"
          checked={offer}
          onChange={(event) => setOffer(event.target.checked)}
        />
        {offer && (
          <>
            <div className="row">
              <NumberField label="الخصم %" name="percent" defaultValue="10" required />
              <NumberField label="صالح للحجز كام يوم" name="days" defaultValue="14" required />
            </div>
            <p className="mute small">
              الخصم على الخدمة اللي فوق، أو على كل خدمات الحجز لو سبتها &quot;أي خدمة&quot;. كل عميل
              يستخدمه مرة واحدة، وبيتشال من الفاتورة لوحده.
            </p>
          </>
        )}
        <Check
          label="تفضل شغالة لوحدها: أي عميل جديد تنطبق عليه الشروط توصله"
          checked={repeats}
          onChange={(event) => setRepeats(event.target.checked)}
        />
        <div className="row">
          {repeats && (
            <NumberField
              label="نفس العميل توصله تاني بعد كام يوم"
              name="repeatDays"
              defaultValue="180"
              required
            />
          )}
          <NumberField
            label="ما تروحش لحد وصلته حملة خلال كام يوم"
            name="quietDays"
            defaultValue="7"
            required
          />
        </div>
      </Form>
    </Dialog>
  );
}
