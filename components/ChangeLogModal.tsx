import {
    memo,
    useCallback,
    useEffect,
    useState,
} from 'react';
import {
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

import BlockListView from '@/components/BlockListView';
import Modal from '@/components/Modal';
import Text from '@/components/Text';
import { SCREEN_HEIGHT } from '@/constants/dimensions';

import changeLogs from '@/changeLog.json';

const LAST_VIEWED_CHANGELOG_VERSION_KEY = '@lastViewedChangelogVersion';
const MAX_VERSIONS_TO_SHOW = 5;

const currentVersion = Constants.expoConfig?.version;

const styles = StyleSheet.create({
    changeList: {
        maxHeight: SCREEN_HEIGHT * 0.4,
    },
    changeRow: {
        flexDirection: 'row',
        gap: 4,
    },
});

function compareVersions(a: string, b: string) {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < 3; i += 1) {
        if (pa[i] !== pb[i]) {
            return (pa[i] ?? 0) - (pb[i] ?? 0);
        }
    }
    return 0;
}

function getUnseenVersions(lastViewed: string, current: string) {
    return Object.keys(changeLogs)
        .filter((version) => (
            compareVersions(version, lastViewed) > 0
            && compareVersions(version, current) <= 0
        ))
        .sort((a, b) => compareVersions(b, a))
        .slice(0, MAX_VERSIONS_TO_SHOW) as (keyof typeof changeLogs)[];
}

function ChangeLogModal() {
    const [versions, setVersions] = useState<(keyof typeof changeLogs)[]>([]);
    const [lastViewedVersion, setLastViewedVersion] = useState<string>();
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        if (!currentVersion) {
            return;
        }
        AsyncStorage.getItem(LAST_VIEWED_CHANGELOG_VERSION_KEY).then((lastViewed) => {
            if (lastViewed === null) {
                AsyncStorage.setItem(LAST_VIEWED_CHANGELOG_VERSION_KEY, currentVersion);
                return;
            }
            const unseen = getUnseenVersions(lastViewed, currentVersion);
            if (unseen.length > 0) {
                setVersions(unseen);
                setLastViewedVersion(lastViewed);
                setVisible(true);
            }
        });
    }, []);

    const handleClose = useCallback(() => {
        setVisible(false);
        if (currentVersion) {
            AsyncStorage.setItem(LAST_VIEWED_CHANGELOG_VERSION_KEY, currentVersion);
        }
    }, []);

    if (versions.length === 0) {
        return null;
    }

    return (
        <Modal
            open="change-log"
            visible={visible}
            onClose={handleClose}
            closeButtonName="Close"
        >
            <BlockListView spacing="sm">
                <Text variant="title">
                    MapSwipe has been updated!
                </Text>
                <Text>
                    {versions.length > 1
                        ? `Here's what's new since v${lastViewedVersion}`
                        : `Here's a summary of what's changed in v${currentVersion}`}
                </Text>
                <ScrollView
                    style={styles.changeList}
                    nestedScrollEnabled
                >
                    <BlockListView spacing="sm">
                        {versions.map((version) => (
                            <BlockListView key={version} spacing="xs">
                                <Text variant="label">
                                    {`v${version}`}
                                </Text>
                                {changeLogs[version].changes.map((change) => (
                                    <View key={change} style={styles.changeRow}>
                                        <Text>-</Text>
                                        <Text>{change}</Text>
                                    </View>
                                ))}
                            </BlockListView>
                        ))}
                    </BlockListView>
                </ScrollView>
            </BlockListView>
        </Modal>
    );
}

export default memo(ChangeLogModal);
