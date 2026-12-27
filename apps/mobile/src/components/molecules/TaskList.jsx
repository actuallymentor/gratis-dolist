import { useCallback } from 'react'
import { FlatList, View } from 'react-native'
import FamilyCard, { FamilyIndex } from './FamilyCard'
import { BODY } from './Page'

const key_of = ( { task } ) => task.id
const Gap = () => <View style={ { height: 7 } } />

/**
 * Vertical list of family entries (Triage, projects, labels, Search); only what's on screen renders.
 * @param {{ entries: object[], index: object, header: React.ReactElement, empty?: React.ReactElement }} props - header scrolls along (title, filter)
 */
export default function TaskList( { entries, index, today, on_complete, on_open, header, empty } ) {
    const render = useCallback( ( { item } ) => <FamilyCard entry={ item } today={ today } on_complete={ on_complete } on_open={ on_open } />, [ today, on_complete, on_open ] )
    return <FamilyIndex.Provider value={ index }>
        <FlatList data={ entries } keyExtractor={ key_of } renderItem={ render } ItemSeparatorComponent={ Gap } ListHeaderComponent={ header } ListEmptyComponent={ empty }
            contentContainerStyle={ BODY } keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        />
    </FamilyIndex.Provider>
}
