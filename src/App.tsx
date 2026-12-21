import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CourseProvider } from '@/content/CourseProvider'
import { NoteRefProvider } from '@/components/NoteRefSheet'
import { HomeScreen } from '@/screens/HomeScreen'
import { RecentScreen } from '@/screens/RecentScreen'
import { NotesReaderScreen } from '@/screens/NotesReaderScreen'
import { TreatiseTrainRoute } from '@/screens/TreatiseTrainRoute'
import { LessonRoute } from '@/screens/LessonRoute'
import { ReviewRoute } from '@/screens/ReviewRoute'
import { StepRoute } from '@/screens/StepRoute'
import { HardWordsScreen } from '@/screens/HardWordsScreen'
import { ProfileScreen } from '@/screens/ProfileScreen'
import { AchievementsScreen } from '@/screens/AchievementsScreen'
import { UpdatePrompt } from '@/components/UpdatePrompt'
import { AppUpdateBanner } from '@/components/AppUpdateBanner'
import { ThemeEffect } from '@/components/ThemeEffect'
import { ViewportHeightEffect } from '@/components/ViewportHeightEffect'

// Outil de développement uniquement (voir tools/content-editor/) : jamais
// chargé en production, `import.meta.env.DEV` retire la route au build.
const ContentEditorScreen = lazy(() => import('@/screens/editor/ContentEditorScreen'))

/**
 * Routage par ancre (`#/...`) : c'est le seul mode qui fonctionne à la fois
 * sur GitHub Pages, où il n'y a pas de réécriture d'URL, et dans la WebView
 * de l'APK, où les pages sont servies depuis le système de fichiers.
 */
export default function App() {
  return (
    <HashRouter>
      <ThemeEffect />
      <ViewportHeightEffect />
      <CourseProvider>
        <NoteRefProvider>
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/accueil" element={<RecentScreen />} />
            <Route path="/lecon/:lessonId" element={<LessonRoute />} />
            <Route path="/fiches/:unitId" element={<NotesReaderScreen />} />
            <Route path="/reperage" element={<TreatiseTrainRoute />} />
            <Route path="/glossaire-revision" element={<TreatiseTrainRoute domain="terms" />} />
            <Route path="/textes-reperage" element={<TreatiseTrainRoute domain="texts" />} />
            <Route path="/revision" element={<ReviewRoute />} />
            <Route path="/etape/:unitId/:stepId" element={<StepRoute />} />
            <Route path="/profil" element={<ProfileScreen />} />
            <Route path="/succes" element={<AchievementsScreen />} />
            {/* Prototype de conception, données en dur — pas encore relié au moteur. */}
            <Route path="/difficiles" element={<HardWordsScreen />} />
            {import.meta.env.DEV && (
              <Route
                path="/editeur"
                element={
                  <Suspense fallback={null}>
                    <ContentEditorScreen />
                  </Suspense>
                }
              />
            )}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </NoteRefProvider>
        <UpdatePrompt />
        <AppUpdateBanner />
      </CourseProvider>
    </HashRouter>
  )
}
