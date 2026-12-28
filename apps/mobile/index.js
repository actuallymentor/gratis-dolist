// The store needs crypto before anything else loads
import './src/modules/polyfills'
import 'expo-router/entry'
import { AppRegistry } from 'react-native'
import AddScreen from './src/components/pages/AddScreen'

// What the Android widget opens (native/java/AddActivity.kt)
AppRegistry.registerComponent( `add`, () => AddScreen )
