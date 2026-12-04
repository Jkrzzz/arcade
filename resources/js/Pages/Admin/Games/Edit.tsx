import GameForm, { GameFormData } from '@/Components/GameForm';
import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { Category, Game } from '@/types';
import { Head, useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

/**
 * Edit title / description, and optionally replace the game file or the
 * screenshot (or remove the screenshot).
 */
export default function Edit({
    game,
    sourceUrl,
    maxUploadKb,
    maxThumbnailKb,
    categories,
}: {
    game: Game;
    sourceUrl: string;
    maxUploadKb: number;
    maxThumbnailKb: number;
    categories: Category[];
}) {
    const { data, setData, post, processing, errors, progress, transform } =
        useForm<GameFormData>({
            title: game.title,
            description: game.description ?? '',
            file: null,
            thumbnail: null,
            remove_thumbnail: false,
            categories: game.categories.map((category) => category.id),
        });

    // PHP cannot read multipart bodies on real PUT requests, so we send a
    // POST with "_method=put" (Laravel method spoofing).
    transform((formData) => ({ ...formData, _method: 'put' }));

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        post(route('admin.games.update', game.id), {
            forceFormData: true,
        });
    };

    return (
        <ArcadeLayout>
            <Head title={`Edit ${game.title}`} />

            <h1 className="mb-8 font-pixel text-lg">EDIT GAME #{game.id}</h1>

            <GameForm
                data={data}
                setData={setData}
                errors={errors}
                categoryOptions={categories}
                processing={processing}
                progress={progress}
                onSubmit={submit}
                submitLabel="Save"
                isEdit
                currentThumbnailUrl={game.thumbnail_url}
                sourceUrl={sourceUrl}
                maxUploadKb={maxUploadKb}
                maxThumbnailKb={maxThumbnailKb}
            />
        </ArcadeLayout>
    );
}
