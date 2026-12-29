import { Navigate, Route, Routes, useLocation } from 'react-router'
import TriagePage from '../components/pages/TriagePage'
import HorizonsPage from '../components/pages/HorizonsPage'
import SettingsPage from '../components/pages/SettingsPage'
import SearchPage from '../components/pages/SearchPage'
import CompletedPage from '../components/pages/CompletedPage'
import CapturePage from '../components/pages/CapturePage'
import SignInPage from '../components/pages/SignInPage'
import AuthorizePage from '../components/pages/AuthorizePage'
import ProjectsPage from '../components/pages/ProjectsPage'
import ProjectPage from '../components/pages/ProjectPage'
import LabelsPage from '../components/pages/LabelsPage'
import LabelPage from '../components/pages/LabelPage'

// Old routes forward with their query (?task= deep links keep opening the task)
function Moved( { to } ) {
    const { search } = useLocation()
    return <Navigate to={ `${ to }${ search }` } replace />
}

export default function AppRoutes() {
    return <Routes>
        <Route path="/" element={ <Navigate to="/horizons" replace /> } />
        <Route path="/capture" element={ <CapturePage /> } />
        <Route path="/triage" element={ <TriagePage /> } />
        <Route path="/inbox" element={ <Moved to="/triage" /> } />
        <Route path="/today" element={ <Moved to="/horizons" /> } />
        <Route path="/horizons" element={ <HorizonsPage /> } />
        <Route path="/horizons/:project_id" element={ <HorizonsPage /> } />
        <Route path="/projects" element={ <ProjectsPage /> } />
        <Route path="/projects/:id" element={ <ProjectPage /> } />
        <Route path="/labels" element={ <LabelsPage /> } />
        <Route path="/labels/:id" element={ <LabelPage /> } />
        <Route path="/search" element={ <SearchPage /> } />
        <Route path="/completed" element={ <CompletedPage /> } />
        <Route path="/settings" element={ <SettingsPage /> } />
        <Route path="/signin" element={ <SignInPage /> } />
        <Route path="/authorize" element={ <AuthorizePage /> } />
        <Route path="*" element={ <Navigate to="/horizons" replace /> } />
    </Routes>
}
