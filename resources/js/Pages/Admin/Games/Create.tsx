import { useTrans } from '@/lib/i18n';
import GameForm, { GameFormData } from '@/Components/GameForm';
import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { Category } from '@/types';
import { Head, useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

/**
 * Upload a new game (title, description, .html file, optional screenshot).
 */
export default function Create({
    maxUploadKb,
    maxThumbnailKb,
    categories,
}: {
    maxUploadKb: number;
    maxThumbnailKb: number;
    categories: Category[];
}) {
    const { t } = useTrans();
    const { data, setData, post, processing, errors, progress } =
        useForm<GameFormData>({
            title: '',
            title_ja: '',
            description: '',
            description_ja: '',
            file: null,
            thumbnail: null,
            remove_thumbnail: false,
            categories: [],
        });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        // A File in the data makes Inertia send multipart/form-data.
        post(route('admin.games.store'));
    };

    return (
        <ArcadeLayout>
            <Head title={t('Upload game')} />

            <h1 className="mb-8 font-pixel text-lg">{t('UPLOAD GAME')}</h1>

            <GameForm
                data={data}
                setData={setData}
                errors={errors}
                categoryOptions={categories}
                processing={processing}
                progress={progress}
                onSubmit={submit}
                submitLabel={t('Upload')}
                isEdit={false}
                maxUploadKb={maxUploadKb}
                maxThumbnailKb={maxThumbnailKb}
            />
        </ArcadeLayout>
    );
}
