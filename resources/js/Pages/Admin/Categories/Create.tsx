import CategoryForm from '@/Components/CategoryForm';
import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { Head, useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export default function Create() {
    const { data, setData, post, processing, errors } = useForm({ name: '' });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.categories.store'));
    };

    return (
        <ArcadeLayout>
            <Head title="New category" />

            <h1 className="mb-8 font-pixel text-lg">NEW CATEGORY</h1>

            <CategoryForm
                name={data.name}
                onNameChange={(value) => setData('name', value)}
                error={errors.name}
                processing={processing}
                onSubmit={submit}
                submitLabel="Create"
            />
        </ArcadeLayout>
    );
}
