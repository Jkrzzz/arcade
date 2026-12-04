import Checkbox from '@/Components/Checkbox';
import GameThumbnail from '@/Components/GameThumbnail';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import ThumbnailCapture from '@/Components/ThumbnailCapture';
import { Category } from '@/types';
import { Link } from '@inertiajs/react';
import { FormEventHandler, useEffect, useMemo, useState } from 'react';

export interface GameFormData {
    title: string;
    description: string;
    file: File | null;
    thumbnail: File | null;
    remove_thumbnail: boolean;
    /** IDs of the checked categories */
    categories: number[];
}

const fileInputClass =
    'block w-full text-sm text-nes-muted file:mr-4 file:border-4 file:border-black file:bg-nes-blue file:px-3 file:py-2 file:font-pixel file:text-[10px] file:text-black';

/**
 * Form fields shared by the Create and Edit pages.
 * The parent page owns the useForm() state and the submit action.
 */
export default function GameForm({
    data,
    setData,
    errors,
    categoryOptions,
    processing,
    progress,
    onSubmit,
    submitLabel,
    isEdit,
    currentThumbnailUrl = null,
    sourceUrl = null,
    maxUploadKb,
    maxThumbnailKb,
}: {
    data: GameFormData;
    setData: <K extends keyof GameFormData>(
        key: K,
        value: GameFormData[K],
    ) => void;
    /** Laravel errors, e.g. "title" or "categories.0" */
    errors: Partial<Record<string, string>>;
    /** All categories, shown as checkboxes */
    categoryOptions: Category[];
    processing: boolean;
    progress: { percentage?: number } | null;
    onSubmit: FormEventHandler;
    submitLabel: string;
    /** Edit page: the game file is optional and the thumbnail can be removed */
    isEdit: boolean;
    currentThumbnailUrl?: string | null;
    /** Edit page: URL that returns the current game HTML as text */
    sourceUrl?: string | null;
    maxUploadKb: number;
    maxThumbnailKb: number;
}) {
    // HTML of the game shown in the auto-capture preview (null = no preview)
    const [captureHtml, setCaptureHtml] = useState<string | null>(null);
    // True once the admin picked a screenshot by hand: auto-capture then
    // no longer replaces it (the "Capture now" button still can).
    const [manualThumbnail, setManualThumbnail] = useState(false);
    const [sourceError, setSourceError] = useState<string | null>(null);

    const chooseGameFile = (file: File | null) => {
        setData('file', file);
        if (file && file.size <= maxUploadKb * 1024) {
            file.text().then(setCaptureHtml);
        }
    };

    const loadCurrentGame = async () => {
        if (!sourceUrl) {
            return;
        }
        setSourceError(null);
        try {
            const response = await fetch(sourceUrl, {
                credentials: 'same-origin',
                headers: { Accept: 'text/plain' },
            });
            if (!response.ok) {
                throw new Error(String(response.status));
            }
            setCaptureHtml(await response.text());
        } catch {
            setSourceError('Could not load the current game.');
        }
    };

    const applyCapturedThumbnail = (file: File) => {
        setData('thumbnail', file);
        setData('remove_thumbnail', false);
        setManualThumbnail(false);
    };

    // Local preview of a newly chosen screenshot (freed again on change)
    const newThumbnailUrl = useMemo(
        () => (data.thumbnail ? URL.createObjectURL(data.thumbnail) : null),
        [data.thumbnail],
    );
    useEffect(
        () => () => {
            if (newThumbnailUrl) {
                URL.revokeObjectURL(newThumbnailUrl);
            }
        },
        [newThumbnailUrl],
    );

    // What the card will look like after saving
    const previewUrl =
        newThumbnailUrl ??
        (data.remove_thumbnail ? null : currentThumbnailUrl);

    return (
        <form onSubmit={onSubmit} className="pixel-box space-y-6 p-6">
            {/* Title */}
            <div>
                <InputLabel htmlFor="title" value="Title" />
                <TextInput
                    id="title"
                    value={data.title}
                    maxLength={80}
                    required
                    isFocused
                    onChange={(e) => setData('title', e.target.value)}
                />
                <p className="mt-1 text-right text-xs text-nes-muted">
                    {data.title.length}/80
                </p>
                <InputError message={errors.title} />
            </div>

            {/* Description */}
            <div>
                <InputLabel htmlFor="description" value="Description" />
                <textarea
                    id="description"
                    value={data.description}
                    maxLength={300}
                    rows={4}
                    className="pixel-input"
                    onChange={(e) => setData('description', e.target.value)}
                />
                <p className="mt-1 text-right text-xs text-nes-muted">
                    {data.description.length}/300
                </p>
                <InputError message={errors.description} />
            </div>

            {/* Categories (checkboxes) */}
            <fieldset>
                <legend className="mb-2 block font-pixel text-[10px] uppercase text-nes-yellow">
                    Categories
                </legend>
                {categoryOptions.length === 0 ? (
                    <p className="text-xs text-nes-muted">
                        No categories yet.{' '}
                        <Link
                            href={route('admin.categories.create')}
                            className="text-nes-blue underline"
                        >
                            Create one
                        </Link>
                        .
                    </p>
                ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {categoryOptions.map((category) => {
                            const checked = data.categories.includes(category.id);
                            return (
                                <label
                                    key={category.id}
                                    className={
                                        'flex cursor-pointer items-center gap-2 border-2 px-3 py-2 text-sm ' +
                                        (checked
                                            ? 'border-nes-green text-nes-text'
                                            : 'border-nes-line text-nes-muted')
                                    }
                                >
                                    <Checkbox
                                        checked={checked}
                                        onChange={(e) =>
                                            setData(
                                                'categories',
                                                e.target.checked
                                                    ? [...data.categories, category.id]
                                                    : data.categories.filter(
                                                          (id) => id !== category.id,
                                                      ),
                                            )
                                        }
                                    />
                                    {category.name}
                                </label>
                            );
                        })}
                    </div>
                )}
                <InputError
                    message={
                        errors.categories ??
                        Object.entries(errors).find(([key]) =>
                            key.startsWith('categories.'),
                        )?.[1]
                    }
                    className="mt-2"
                />
            </fieldset>

            {/* Game file */}
            <div>
                <InputLabel
                    htmlFor="file"
                    value={isEdit ? 'Replace game file (optional)' : 'Game file'}
                />
                <input
                    id="file"
                    type="file"
                    accept=".html,.htm,text/html"
                    required={!isEdit}
                    className={fileInputClass}
                    onChange={(e) => chooseGameFile(e.target.files?.[0] ?? null)}
                />
                <p className="mt-2 text-xs text-nes-muted">
                    Single .html or .htm file, max {maxUploadKb} KB. No
                    iframe/object/embed and no external http(s) links in
                    src/href. Everything must be inline.
                </p>
                <InputError message={errors.file} className="mt-1" />
            </div>

            {/* Thumbnail (optional screenshot) */}
            <div>
                <InputLabel
                    htmlFor="thumbnail"
                    value="Screenshot thumbnail (optional)"
                />

                {/* Auto-capture: the game runs here and a snapshot is taken */}
                {captureHtml ? (
                    <div className="mb-4">
                        <ThumbnailCapture
                            html={captureHtml}
                            autoCapture={!manualThumbnail}
                            onCapture={applyCapturedThumbnail}
                        />
                    </div>
                ) : (
                    <p className="mb-4 text-xs text-nes-muted">
                        {isEdit
                            ? 'Load the game to take a snapshot automatically, or upload one below.'
                            : 'Choose a game file above: a snapshot is taken automatically.'}
                    </p>
                )}

                {isEdit && sourceUrl && !captureHtml && (
                    <div className="mb-4">
                        <button
                            type="button"
                            onClick={loadCurrentGame}
                            className="btn-blue"
                        >
                            ⚙ Auto-generate from current game
                        </button>
                        <InputError message={sourceError ?? undefined} className="mt-2" />
                    </div>
                )}

                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    <div className="w-full shrink-0 sm:w-56">
                        <GameThumbnail
                            title={data.title || '?'}
                            src={previewUrl}
                        />
                        <p className="mt-1 text-center text-xs text-nes-muted">
                            Preview
                        </p>
                    </div>

                    <div className="flex-1 space-y-3">
                        <input
                            id="thumbnail"
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                            className={fileInputClass}
                            onChange={(e) => {
                                const file = e.target.files?.[0] ?? null;
                                setData('thumbnail', file);
                                setManualThumbnail(file !== null);
                            }}
                        />
                        <p className="text-xs text-nes-muted">
                            Or upload your own: PNG, JPG or WebP, max{' '}
                            {maxThumbnailKb} KB. Without any thumbnail, a pixel
                            sprite is drawn from the title.
                        </p>

                        {isEdit && currentThumbnailUrl && !data.thumbnail && (
                            <label className="flex items-center gap-2">
                                <Checkbox
                                    checked={data.remove_thumbnail}
                                    onChange={(e) =>
                                        setData(
                                            'remove_thumbnail',
                                            e.target.checked,
                                        )
                                    }
                                />
                                <span className="text-sm text-nes-muted">
                                    Remove current screenshot
                                </span>
                            </label>
                        )}

                        <InputError message={errors.thumbnail} />
                    </div>
                </div>
            </div>

            {progress && (
                <progress
                    value={progress.percentage}
                    max="100"
                    className="w-full"
                >
                    {progress.percentage}%
                </progress>
            )}

            <div className="flex items-center gap-3">
                <PrimaryButton disabled={processing}>{submitLabel}</PrimaryButton>
                <Link href={route('admin.games.index')} className="btn-ghost">
                    Cancel
                </Link>
            </div>
        </form>
    );
}
