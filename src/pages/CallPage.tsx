import { Phone } from 'lucide-react';
import { Empty, PageHeader } from '../components/ui';

// Qo'ng'iroq bo'limi hali ishlab chiqilmoqda — hozircha faqat "Jarayonda" yozuvi.
export default function CallPage() {
  return (
    <>
      <PageHeader title="Qo‘ng‘iroq" />
      <Empty icon={<Phone size={28} />} title="Jarayonda" message="Bu bo‘lim tez orada ishga tushadi." />
    </>
  );
}
