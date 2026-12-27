import { Tabs } from 'expo-router'

// Each page draws the tab bar itself (molecules/Page), so pages pushed on top keep it too
export const unstable_settings = { initialRouteName: `index` }
export default function TabsLayout() {
    return <Tabs tabBar={ () => null } screenOptions={ { headerShown: false } } backBehavior="history">
        { [ `index`, `triage`, `horizons`, `projects`, `labels`, `search`, `completed`, `settings` ].map( name => <Tabs.Screen key={ name } name={ name } /> ) }
    </Tabs>
}
