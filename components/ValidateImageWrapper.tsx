import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    ActivityIndicator,
    LayoutChangeEvent,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    type ViewStyle,
} from 'react-native';
import {
    Gesture,
    GestureDetector,
} from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
} from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';
import {
    Image as ExpoImage,
    type ImageLoadEventData,
} from 'expo-image';

import { SPACING_3XS } from '@/constants/dimensions';
import upgradeToHttps from '@/utils/url';

import HideTileSelectionButton from './HideTileSelectionButton';

// expo-image (memory+disk cache, fast decode) wrapped so the pinch-zoom
// transform can animate it via reanimated.
const AnimatedImage = Animated.createAnimatedComponent(ExpoImage);

const styles = StyleSheet.create({
    container: {
        flex: 2,
        justifyContent: 'center',
        position: 'relative',
        alignItems: 'center',
        // Fill the slot rather than a hardcoded screen width — the tutorial slot
        // is padded/narrower, and a fixed SCREEN_WIDTH overflowed it and pushed
        // the centered hide button off-center.
        width: '100%',
    },
    image: {
        width: '100%',
        height: '100%',
    },
    loader: {
        position: 'absolute',
        zIndex: 1,
    },
    retryContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    retryText: {
        color: 'white',
        fontSize: 16,
        marginTop: 10,
    },
    svg: {
        zIndex: 11,
    },
    hideButton: {
        position: 'absolute',
        zIndex: 12,
    },
});

interface ImageDimensions {
    clientHeight?: number;
    clientWidth?: number;
    naturalHeight?: number;
    naturalWidth?: number;
}

interface BboxResult {
    x: string;
    y: string;
    width: string;
    height: string;
}

function calculateBbox(
    imageDimensions: ImageDimensions | undefined,
    bbox: [number, number, number, number] | undefined,
): BboxResult | undefined {
    if (!imageDimensions || !bbox) return undefined;
    const {
        naturalHeight, naturalWidth, clientHeight, clientWidth,
    } = imageDimensions;
    if (!naturalHeight || !naturalWidth || !clientHeight || !clientWidth) return undefined;

    const containerAspectRatio = clientWidth / clientHeight;
    const imageAspectRatio = naturalWidth / naturalHeight;

    const renderedHeight = imageAspectRatio > containerAspectRatio
        ? clientWidth / imageAspectRatio
        : clientHeight;

    const renderedWidth = containerAspectRatio > imageAspectRatio
        ? clientHeight * imageAspectRatio
        : clientWidth;

    const xExcess = clientWidth - renderedWidth;
    const yExcess = clientHeight - renderedHeight;

    const [x1, y1, w, h] = bbox;

    return {
        x: `${(x1 / naturalWidth) * renderedWidth + xExcess / 2}px`,
        y: `${(y1 / naturalHeight) * renderedHeight + yExcess / 2}px`,
        width: `${(w / naturalWidth) * renderedWidth}px`,
        height: `${(h / naturalHeight) * renderedHeight}px`,
    };
}

function getHideButtonPosition(dimensions: ImageDimensions | undefined): ViewStyle {
    const {
        naturalHeight, naturalWidth, clientHeight, clientWidth,
    } = dimensions ?? {};
    if (!naturalHeight || !naturalWidth || !clientHeight || !clientWidth) return {};
    const scale = Math.min(clientWidth / naturalWidth, clientHeight / naturalHeight);
    return {
        right: (clientWidth - naturalWidth * scale) / 2 + SPACING_3XS,
        bottom: (clientHeight - naturalHeight * scale) / 2 + SPACING_3XS,
    };
}

interface ImageWrapperProps {
    item: { url: string };
    itemIndex: number;
    onImageLoadStart: (itemKey: number) => void;
    onImageLoadEnd: (itemKey: number) => void;
    bbox: [number, number, number, number] | undefined;
}

export default function ImageWrapper({
    item,
    itemIndex,
    onImageLoadStart,
    onImageLoadEnd,
    bbox,
}: ImageWrapperProps) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [retryKey, setRetryKey] = useState(0);
    const [imageDimensions, setImageDimensions] = useState<ImageDimensions>();
    // Once the image has loaded, a later (cache-served) reload must not re-show
    // the spinner — its onLoadEnd often doesn't re-fire, leaving it stuck.
    const loadedRef = useRef(false);

    // Stable source so parent re-renders don't trigger a spurious reload.
    const source = useMemo(() => ({ uri: upgradeToHttps(item.url) }), [item.url]);

    useEffect(() => {
        onImageLoadStart(itemIndex);
    }, [onImageLoadStart, itemIndex]);

    const handleLoadStart = useCallback(() => {
        if (loadedRef.current) {
            return;
        }
        onImageLoadStart(itemIndex);
        setLoading(true);
    }, [onImageLoadStart, itemIndex]);

    const handleLoad = useCallback((event: ImageLoadEventData) => {
        loadedRef.current = true;
        setLoading(false);
        onImageLoadEnd(itemIndex);

        // expo-image's load event carries the natural dimensions, so we no
        // longer need a separate Image.getSize() fetch for the bbox math.
        const { width, height } = event.source;
        if (width && height) {
            setImageDimensions((prev) => ({
                ...prev,
                naturalWidth: width,
                naturalHeight: height,
            }));
        }
    }, [onImageLoadEnd, itemIndex]);

    const handleError = useCallback(() => {
        setLoading(false);
        setError(true);
    }, []);

    const handleRetry = useCallback(() => {
        loadedRef.current = false;
        setLoading(true);
        setError(false);
        setRetryKey((k) => k + 1);
    }, []);

    const handleLoadEnd = useCallback(() => {
        loadedRef.current = true;
        onImageLoadEnd(itemIndex);
        setLoading(false);
    }, [onImageLoadEnd, itemIndex]);

    const handleLayout = useCallback((event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        setImageDimensions((prev) => ({
            ...prev,
            clientWidth: width,
            clientHeight: height,
        }));
    }, []);

    const bboxForBox = calculateBbox(imageDimensions, bbox);

    const scale = useSharedValue(1);
    const focalX = useSharedValue(0);
    const focalY = useSharedValue(0);
    const baseScale = useSharedValue(1);
    const lastFocalX = useSharedValue<number | null>(null);
    const lastFocalY = useSharedValue<number | null>(null);

    const pinchGesture = Gesture.Pinch()
        .onBegin(() => {
            baseScale.value = scale.value;
            lastFocalX.value = null;
            lastFocalY.value = null;
        })
        .onUpdate((e) => {
            const newScale = baseScale.value * e.scale;

            const deltaX = lastFocalX.value != null ? e.focalX - lastFocalX.value : 0;
            const deltaY = lastFocalY.value != null ? e.focalY - lastFocalY.value : 0;

            lastFocalX.value = e.focalX;
            lastFocalY.value = e.focalY;

            scale.value = newScale;
            focalX.value += deltaX;
            focalY.value += deltaY;
        })
        .onEnd(() => {
            baseScale.value = 1;
            lastFocalX.value = null;
            lastFocalY.value = null;
            scale.value = 1;
            focalX.value = 0;
            focalY.value = 0;
        });

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: -focalX.value },
            { translateY: -focalY.value },
            { scale: scale.value },
            { translateX: focalX.value },
            { translateY: focalY.value },
        ],
    }));

    const [hideShapeSource, setHideShapeSourceValue] = useState(false);
    const handleHideTilePressIn = useCallback(() => {
        setHideShapeSourceValue(true);
    }, []);

    const handleHideTilePressOut = useCallback(() => {
        setHideShapeSourceValue(false);
    }, []);

    return (
        <GestureDetector gesture={pinchGesture}>
            <View onLayout={handleLayout} style={styles.container}>
                {loading && (
                    <ActivityIndicator
                        size="large"
                        style={styles.loader}
                    />
                )}
                {!error ? (
                    <AnimatedImage
                        key={retryKey}
                        source={source}
                        style={[styles.image, animatedStyle]}
                        contentFit="contain"
                        cachePolicy="memory-disk"
                        // No fade, matching the previous Image's fadeDuration={0}
                        // — keeps the loading behaviour identical.
                        transition={0}
                        onLoadStart={handleLoadStart}
                        onLoad={handleLoad}
                        onLoadEnd={handleLoadEnd}
                        onError={handleError}
                    />
                ) : (
                    <View style={styles.retryContainer}>
                        <Text style={styles.retryText}>Failed to load image.</Text>
                        <TouchableOpacity onPress={handleRetry}>
                            <Text style={styles.retryText}>Tap to retry</Text>
                        </TouchableOpacity>
                    </View>
                )}
                {!error && bboxForBox && !hideShapeSource && (
                    <Animated.View
                        style={[StyleSheet.absoluteFill, animatedStyle, styles.svg]}
                        pointerEvents="none"
                    >
                        <Svg
                            style={[StyleSheet.absoluteFill, styles.svg]}
                            pointerEvents="none"
                        >
                            <Rect
                                x={bboxForBox.x}
                                y={bboxForBox.y}
                                width={bboxForBox.width}
                                height={bboxForBox.height}
                                stroke="#f00"
                                strokeWidth={2}
                                fill="#fff"
                                fillOpacity="0.1"
                            />
                        </Svg>
                    </Animated.View>
                )}
                {!error && bboxForBox && (
                    <HideTileSelectionButton
                        isPressed={hideShapeSource}
                        handleHideTileSelectionPressIn={handleHideTilePressIn}
                        handleHideTileSelectionPressOut={handleHideTilePressOut}
                        containerStyle={[
                            styles.hideButton,
                            getHideButtonPosition(imageDimensions),
                        ]}
                    />
                )}
            </View>
        </GestureDetector>
    );
}
