import { useTrans } from '@/lib/i18n';
import CategoryForm from '@/Components/CategoryForm';
import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { Category } from '@/types';
import { Head, useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export default function Edit({ category }: { category: Category }) {
    const { t } = useTrans();
    const { data, setData, put, processing, errors } = useForm({
        name: category.name,
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        put(route('admin.categories.update', category.id));
    };

    return (
        <ArcadeLayout>
            <Head title={t('Edit :name', { name: category.name })} />

            <h1 className="mb-8 font-pixel text-lg">{t('EDIT CATEGORY')}</h1>

            <CategoryForm
                name={data.name}
                onNameChange={(value) => setData('name', value)}
                error={errors.name}
                processing={processing}
                onSubmit={submit}
                submitLabel={t('Save')}
            />
        </ArcadeLayout>
    );
}
