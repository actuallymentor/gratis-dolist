import { View } from 'react-native'
import { Plus } from 'lucide-react-native'
import IconButton from './IconButton'
import Input from './Input'

// "New project…" / "New label…": type and Done, or the + once there's text
export default function CreateLine( { value, on_change, on_create, label, button, placeholder } ) {
    return <View style={ { justifyContent: `center`, marginBottom: 12 } }>
        <Input value={ value } label={ label } placeholder={ placeholder } returnKeyType="done" submitBehavior="submit" onChangeText={ on_change } onSubmitEditing={ on_create } style={ { paddingRight: 48 } } />
        { !!value.trim() && <IconButton icon={ Plus } label={ button } tone="accent_strong" onPress={ on_create } style={ { position: `absolute`, right: 5 } } /> }
    </View>
}
