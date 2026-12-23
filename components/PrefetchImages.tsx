import {
    StyleSheet,
    View,
} from 'react-native';
import { Image } from 'expo-image';
import { isDefined } from '@togglecorp/fujs';

import upgradeToHttps from '@/utils/url';

export const PREFETCH_SCREEN_COUNT = 3;

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        opacity: 0,
    },
    // Must not be empty: expo-image skips loading for zero-sized views.
    image: {
        width: 1,
        height: 1,
    },
});

interface Props {
    urls: (string | undefined)[];
}

// Image.prefetch crashes on Android after an offline retry (fixed in expo-image 58).
function PrefetchImages(props: Props) {
    const { urls } = props;

    const uniqueUrls = [...new Set(urls.filter(isDefined).map(upgradeToHttps))];

    return (
        <View
            style={styles.container}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            {uniqueUrls.map((url) => (
                <Image
                    key={url}
                    source={{ uri: url }}
                    style={styles.image}
                />
            ))}
        </View>
    );
}

export default PrefetchImages;
