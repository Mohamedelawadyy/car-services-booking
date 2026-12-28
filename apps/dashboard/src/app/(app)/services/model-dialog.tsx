import { api } from '@/lib/api';
import type { CarModel } from '@/lib/types';
import { Check, Dialog, Field, Form, NumberField } from '@/ui/kit';

export const ModelDialog = ({
  model,
  onClose,
  onDone,
}: {
  model: CarModel | null;
  onClose: () => void;
  onDone: () => void;
}) => (
  <Dialog title={model ? 'تعديل الموديل' : 'موديل جديد'} onClose={onClose}>
    <Form
      submit="حفظ"
      onSubmit={async (fields) => {
        const body = {
          make: fields.text('make'),
          name: fields.text('name'),
          yearFrom: fields.number('from'),
          yearTo: fields.numberOrNull('to'),
        };
        if (model)
          await api.patch(`/car-models/${model.id}`, { ...body, active: fields.checked('active') });
        else await api.post('/car-models', body);
        onDone();
      }}
    >
      <div className="row">
        <Field label="الماركة" name="make" defaultValue={model?.make} required />
        <Field label="الموديل" name="name" defaultValue={model?.name} required />
      </div>
      <div className="row">
        <NumberField label="من سنة" name="from" defaultValue={model?.yearFrom} required />
        <NumberField
          label="لحد سنة (سيبها فاضية لو لسه بيتصنع)"
          name="to"
          defaultValue={model?.yearTo ?? ''}
        />
      </div>
      {model && (
        <Check name="active" label="العملاء يقدروا يختاروه" defaultChecked={model.active} />
      )}
    </Form>
  </Dialog>
);
