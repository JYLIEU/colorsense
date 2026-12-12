
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { CompositionLibrary } from "@/components/composition/CompositionLibrary";

export default function StudioLooksPage() {
    return (
        <ProtectedRoute>
            <CompositionLibrary />
        </ProtectedRoute>
    );
}
