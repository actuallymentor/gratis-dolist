import { memo } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ArrowRightLeft, CalendarDays, ChevronDown, ChevronRight, Clock, CornerDownRight, CornerLeftUp, Flag, Hash, Repeat, Tag } from 'lucide-react-native'
import { plain_text, resolve_date_label } from '@dolist/core'
import { hex_of } from '@dolist/app'
import Check from '../atoms/Check'
import IconButton from '../atoms/IconButton'
import RichText from '../atoms/RichText'
import T from '../atoms/T'
import { soft, themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    card: { flexDirection: `row`, alignItems: `flex-start`, gap: 11, paddingVertical: 11, paddingHorizontal: 12, borderRadius: c.radius_sm, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line_soft },
    flash: { borderColor: c.accent, backgroundColor: c.accent_tint },
    pressed: { borderColor: c.line, backgroundColor: c.sunk },
    meta: { flexDirection: `row`, flexWrap: `wrap`, columnGap: 10, rowGap: 4, marginTop: 4, alignItems: `center` },
    item: { flexDirection: `row`, alignItems: `center`, gap: 4, maxWidth: `100%` },
    tinted: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 },
    crumb: { flexDirection: `row`, alignItems: `center`, gap: 4, marginBottom: 2 },
} ) )

// One quiet detail: icon + words
const Meta = ( { icon: Icon, tone = `muted`, icon_tone = tone, label, children } ) => {
    const c = use_theme()
    return <View style={ use_styles().item } accessible={ !!label } accessibilityLabel={ label }>
        <Icon size={ 13 } color={ c[ icon_tone ] } />
        { children && <T tone={ tone } size={ 13 } style={ { flexShrink: 1 } }>{ children }</T> }
    </View>
}

// To VoiceOver a button is one thing: the check, project and move buttons inside a card that is one can't be reached.
// So on iOS the title is the button that opens the task, and the card itself only takes taps
const IOS = Platform.OS === `ios`

/**
 * One task: check, title (a tap opens it), quiet meta line.
 * Family props (all optional): parent = breadcrumb above the title; cause = subtask that dated this card;
 * done_count / total_count = subtasks, a fold toggle while some are open (open, on_toggle); hide_project on children sharing the parent's.
 * on_move = the Move button, and a long press anywhere on the card.
 * Memoized because lists render many.
 */
function TaskCard( { task, today, on_complete, on_open, on_move, parent, cause, done_count = 0, total_count = 0, open, on_toggle, hide_project, flash } ) {

    const c = use_theme()
    const styles = use_styles()
    const router = useRouter()

    const { priority, scheduled, deadline, deadline_time, time, labels = [], project, project_id, project_color, recur } = task
    const tint = hex_of( project_color )
    const cause_date = cause && [ cause.scheduled, cause.deadline ].filter( Boolean ).sort()[ 0 ]
    const title = plain_text( task.title )
    const Fold = open ? ChevronDown : ChevronRight
    const has_meta = total_count > 0 || cause || scheduled || time || deadline || recur || project && !hide_project || labels.length > 0

    const hold = on_move && ( () => on_move( task ) ) // the chips take touches of their own, so they need it too
    const spoken = { accessibilityLabel: title, accessibilityHint: `Opens the task` }

    return <Pressable onPress={ () => on_open( task ) } onLongPress={ hold } accessible={ !IOS } { ...!IOS && spoken } testID={ `task-${ task.id }` }
        style={ ( { pressed } ) => [ styles.card, pressed && styles.pressed, flash && styles.flash ] }
    >
        <Check priority={ priority } label={ `Complete ${ title }` } on_press={ () => on_complete( task ) } style={ { marginTop: parent ? 21 : 1 } } />

        <View style={ { flex: 1 } }>
            { parent && <Pressable style={ styles.crumb } hitSlop={ 8 } accessibilityRole="button" accessibilityLabel={ `Open parent task ${ plain_text( parent.title ) }` } onPress={ () => on_open( parent, { from: task.id } ) }>
                <CornerLeftUp size={ 12 } color={ c.faint } /><T tone="faint" size={ 12.5 } numberOfLines={ 1 } style={ { flexShrink: 1 } }>{ plain_text( parent.title ) }</T>
            </Pressable> }

            <View { ...IOS && { ...spoken, accessible: true, accessibilityRole: `button`, onAccessibilityTap: () => on_open( task ) } }>
                <T weight={ 500 } style={ { lineHeight: 22 } }><RichText text={ task.title } /></T>
            </View>

            { has_meta && <View style={ styles.meta }>
                { total_count > done_count && <Pressable style={ styles.item } hitSlop={ 14 } onPress={ on_toggle } onLongPress={ hold } accessibilityRole="button" accessibilityState={ { expanded: !!open } }
                    accessibilityLabel={ `${ open ? `Hide` : `Show` } subtasks of ${ title }, ${ done_count } of ${ total_count } done` }
                >
                    <T tone="muted" size={ 13 }>{ done_count }/{ total_count }</T><Fold size={ 13 } color={ c.muted } />
                </Pressable> }
                { total_count > 0 && total_count === done_count && <T tone="muted" size={ 13 }>{ done_count }/{ total_count }</T> }
                { cause && <Meta icon={ CornerDownRight } tone={ cause_date < today ? `bad` : `accent_strong` }>{ resolve_date_label( cause_date, today ) } · { plain_text( cause.title ) }</Meta> }
                { scheduled && <Meta icon={ CalendarDays } tone={ scheduled < today ? `bad` : `muted` }>{ resolve_date_label( scheduled, today ) }</Meta> }
                { time && <Meta icon={ Clock }>{ time }</Meta> }
                { deadline && <Meta icon={ Flag } icon_tone="bad" label={ `Deadline ${ resolve_date_label( deadline, today ) } ${ deadline_time || `` }` }>{ resolve_date_label( deadline, today ) }{ deadline_time && ` ${ deadline_time }` }</Meta> }
                { recur && <Meta icon={ Repeat } label="Repeats" /> }
                { project && !hide_project && <Pressable hitSlop={ 8 } accessibilityRole="link" accessibilityLabel={ `Open project ${ project }` } onPress={ () => router.push( `/projects/${ project_id }` ) } onLongPress={ hold }
                    style={ [ styles.item, tint && styles.tinted, tint && { backgroundColor: soft( tint, .16 ) } ] }
                >
                    <Hash size={ 13 } color={ tint || c.muted } /><T tone={ tint ? `fg` : `muted` } size={ 13 } style={ { flexShrink: 1 } }>{ project }</T>
                </Pressable> }
                { labels.map( label => <Meta key={ label } icon={ Tag }>{ label }</Meta> ) }
            </View> }
        </View>

        { on_move && <IconButton icon={ ArrowRightLeft } label={ `Move ${ title }` } size={ 17 } tone="faint" style={ { marginVertical: -6, marginRight: -6 } } onPress={ () => on_move( task ) } /> }
    </Pressable>
}

export default memo( TaskCard )
