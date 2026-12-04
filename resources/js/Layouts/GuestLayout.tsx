import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { PropsWithChildren } from 'react';

/**
 * Layout for the login page: the normal arcade layout with a
 * small centered box.
 */
export default function Guest({ children }: PropsWithChildren) {
    return (
        <ArcadeLayout>
            <div className="pixel-box mx-auto w-full max-w-md p-6">
                {children}
            </div>
        </ArcadeLayout>
    );
}
