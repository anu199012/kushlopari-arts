// app/category/[id].tsx

import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { doc, getDoc } from "firebase/firestore";
import { getDownloadURL, getStorage, ref } from "firebase/storage";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  FlatList,
  GestureResponderEvent,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewProps,
} from "react-native";
import {
  State as GHState,
  PinchGestureHandler,
  PinchGestureHandlerGestureEvent,
  PinchGestureHandlerStateChangeEvent,
} from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import { PageHead } from "@/components/page-head";
import { CircleIconButton } from "@/components/circle-icon-button";
import { db } from "../../src/firebaseConfig";
import {
  normalizeCategoryData,
  pickDescription,
  pickDisplayName,
} from "../../src/categoryFields";




const CARD_ASPECT = 0.55; // relative height proportion (you can change)

/**
 * SafeView
 * - For this file only: wraps children so any plain-string child is wrapped with <Text>
 * - This prevents "Unexpected text node" errors on web where a string appears directly inside a View.
 * - For normal children (elements, arrays, numbers), it forwards them unchanged.
 */
function SafeView(props: ViewProps & { children?: any }) {
  const { children, ...rest } = props;

  // helper to wrap plain string/number into Text
  const wrapChild = (child: any, idx?: number) => {
    if (child === null || child === undefined) return child;
    if (typeof child === "string" || typeof child === "number") {
      // preserve whitespace and styling if needed by letting caller style <Text>
      return (
        <Text key={idx} selectable={false}>
          {String(child)}
        </Text>
      );
    }
    return child;
  };

  // normalize children array and wrap strings
  if (Array.isArray(children)) {
    const wrapped = children.map((c, i) => wrapChild(c, i));
    return <View {...rest}>{wrapped}</View>;
  } else {
    return <View {...rest}>{wrapChild(children)}</View>;
  }
}

export default function CategoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const storage = getStorage();

  const { width: runtimeWidth, height: runtimeHeight } = useWindowDimensions();
  const pagePath = `/category/${encodeURIComponent(String(id ?? ""))}`;
  const CARD_WIDTH = Math.round(runtimeWidth);
  const CARD_HEIGHT = Math.round(runtimeHeight * CARD_ASPECT);
  const ITEM_FULL_LENGTH = CARD_WIDTH;

  const [category, setCategory] = useState<any | null>(null);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [fsIndex, setFsIndex] = useState(0);
  const [fsZoom, setFsZoom] = useState(MIN_ZOOM);
  const [fsSize, setFsSize] = useState<{ w: number; h: number } | null>(null);
  const fsListRef = useRef<FlatList<string> | null>(null);

  // Switching images always starts the next one at 100%.
  useEffect(() => setZoom(MIN_ZOOM), [currentIndex]);
  useEffect(() => setFsZoom(MIN_ZOOM), [fsIndex]);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const flatListRef = useRef<FlatList<string> | null>(null);

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: any[] }) => {
      if (viewableItems && viewableItems.length > 0) {
        const index = viewableItems[0].index ?? 0;
        setCurrentIndex(index);
        animateFade(index);
      }
    }
  ).current;

  useEffect(() => {
    if (!id) return;
    let mounted = true;

    const fetchCategory = async () => {
      try {
        setLoading(true);
        const docRef = doc(db, "categories", String(id));
        const snap = await getDoc(docRef);

        if (!snap.exists()) {
          if (mounted) {
            setCategory(null);
            setImageUrls([]);
          }
          return;
        }


        const data = normalizeCategoryData(
          snap.id,
          snap.data() as Record<string, unknown>
        );
        if (!mounted) return;

        setCategory(data);

        const rawImages = data.images ?? data.image ?? data.imagesArray;
        let imagesArray: string[] =
          Array.isArray(rawImages)
            ? rawImages
              .map((it: any) =>
                typeof it === "string" ? it : it?.url ?? it?.downloadURL ?? it?.path ?? null
              )
              .filter(Boolean)
            : typeof rawImages === "string" && rawImages.includes(",")
              ? rawImages.split(",").map((p: string) => p.trim()).filter(Boolean)
              : typeof rawImages === "string" && rawImages.length
                ? [rawImages]
                : [];

        // Cover photo (imageUrl) should always show first when opening a module
        const cover =
          data.imageUrl ??
          data.coverUrl ??
          data.coverImage ??
          data.thumbnailUrl ??
          null;

        if (cover && typeof cover === "string") {
          const alreadyFirst =
            imagesArray.length > 0 &&
            (imagesArray[0] === cover ||
              imagesArray[0].includes(cover) ||
              cover.includes(imagesArray[0]));
          const alreadyIncluded = imagesArray.some(
            (u) => u === cover || u.includes(cover) || cover.includes(u)
          );
          if (!alreadyIncluded) {
            imagesArray = [cover, ...imagesArray];
          } else if (!alreadyFirst) {
            imagesArray = [
              cover,
              ...imagesArray.filter(
                (u) => !(u === cover || u.includes(cover) || cover.includes(u))
              ),
            ];
          }
        } else if (imagesArray.length === 0 && typeof data.imageUrl === "string" && data.imageUrl) {
          imagesArray = [data.imageUrl];
        }

        const resolved = await Promise.all(
          imagesArray.map(async (candidate: string) => {
            if (!candidate) return null;
            if (/^https?:\/\//i.test(candidate)) return candidate;
            try {
              return await getDownloadURL(ref(storage, candidate));
            } catch {
              try {
                const stripped = candidate.replace(/^gs:\/\/[^/]+\//i, "");
                return await getDownloadURL(ref(storage, stripped));
              } catch {
                return null;
              }
            }
          })
        );

        if (mounted) {
          const final = resolved.filter(Boolean) as string[];
          setImageUrls(final);
          setCurrentIndex(0);
          try {
            flatListRef.current?.scrollToOffset({ offset: 0, animated: false } as any);
          } catch {
            /* ignore */
          }
        }
      } catch (err) {
        console.warn("fetchCategory error:", err);
        if (mounted) {
          setCategory(null);
          setImageUrls([]);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchCategory();
    return () => {
      mounted = false;
    };
  }, [id, storage]);

  const animateFade = useCallback(
    (toIndex: number) => {
      fadeAnim.setValue(0);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: Platform.OS !== "web",
      }).start();
    },
    [fadeAnim]
  );

  const handlePrev = useCallback(() => {
    const newIndex = Math.max(0, currentIndex - 1);
    if (newIndex === currentIndex) return;
    try {
      flatListRef.current?.scrollToIndex({ index: newIndex, animated: true });
    } catch {
      flatListRef.current?.scrollToOffset({ offset: newIndex * ITEM_FULL_LENGTH, animated: true } as any);
    }
    setCurrentIndex(newIndex);
    animateFade(newIndex);
  }, [currentIndex, animateFade, ITEM_FULL_LENGTH]);

  const handleNext = useCallback(() => {
    const newIndex = Math.min(imageUrls.length - 1, currentIndex + 1);
    if (newIndex === currentIndex) return;
    try {
      flatListRef.current?.scrollToIndex({ index: newIndex, animated: true });
    } catch {
      flatListRef.current?.scrollToOffset({ offset: newIndex * ITEM_FULL_LENGTH, animated: true } as any);
    }
    setCurrentIndex(newIndex);
    animateFade(newIndex);
  }, [currentIndex, imageUrls.length, animateFade, ITEM_FULL_LENGTH]);

  const onPressShare = async () => {
    const url = imageUrls[currentIndex] ?? undefined;
    try {
      await Share.share({
        message: `${category?.name ?? "Image"}${url ? `\n${url}` : ""}`,
        url,
        title: category?.name ?? "Image",
      } as any);
    } catch (err) {
      console.warn("Share error", err);
    }
  };

  const openFullscreen = () => {
    setFsIndex(currentIndex);
    setFsZoom(MIN_ZOOM);
    setFullscreenOpen(true);
  };

  const closeFullscreen = () => {
    setFullscreenOpen(false);
    // Return to the gallery on the image that was last viewed fullscreen.
    if (fsIndex !== currentIndex) {
      setCurrentIndex(fsIndex);
      flatListRef.current?.scrollToOffset({ offset: fsIndex * ITEM_FULL_LENGTH, animated: false });
    }
  };

  const goToFullscreenIndex = (index: number) => {
    if (!fsSize || index < 0 || index >= imageUrls.length) return;
    fsListRef.current?.scrollToOffset({ offset: index * fsSize.w, animated: true });
    setFsIndex(index);
  };

  if (loading) {
    return (
      <SafeView style={styles.centered}>
        <PageHead title="Gallery" />
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color="#fff" />
      </SafeView>
    );
  }

  if (!category) {
    return (
      <SafeView style={styles.centered}>
        <PageHead title="Gallery" />
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.headerBack}
        >
          <Ionicons name="close" size={28} color="#fff" />
        </Pressable>
      </SafeView>
    );
  }

  const name = pickDisplayName(category, String(category.id));
  const description = pickDescription(category);

  const imagesForList = imageUrls && imageUrls.length ? imageUrls : [];

  return (
    <SafeAreaView style={styles.page}>
      <PageHead
        title={name}
        description={`${name} by artist Dileep Kampati. View the gallery and order a custom piece on WhatsApp.`}
        path={pagePath}
      />
      <StatusBar barStyle="light-content" />
      {/* Header */}
      <SafeView style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.headerBack}
        >
          <Ionicons name="close" size={28} color="#fff" />
        </Pressable>

        <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
          {name}
        </Text>

        <SafeView style={{ width: 40 }} />
      </SafeView>

      {/* Image Card Area (single full-width image) */}
      <SafeView
        style={[
          styles.cardArea,
          {
            height: CARD_HEIGHT,
            marginTop: 16,
          },
        ]}
      >


        {imagesForList.length === 0 ? (
          <SafeView style={[styles.card, styles.emptyCard]}>
            <Text style={{ color: "#888" }}>Images coming soon.</Text>
          </SafeView>
        ) : (
          <Animated.View style={{ opacity: fadeAnim, width: CARD_WIDTH }}>
            <FlatList
              ref={flatListRef}
              data={imagesForList}
              keyExtractor={(it, idx) => `${idx}-${it}`}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              snapToInterval={ITEM_FULL_LENGTH}
              decelerationRate="fast"
              renderItem={({ item, index }) => (
                <SafeView style={{ width: CARD_WIDTH, height: CARD_HEIGHT, alignItems: "center", justifyContent: "center" }}>
                  <SafeView style={{ width: "100%", height: "100%", borderRadius: 0, overflow: "hidden", backgroundColor: "#000", justifyContent: "center", alignItems: "center" }}>
                    <ZoomableImage
                      uri={item}
                      width={CARD_WIDTH}
                      height={CARD_HEIGHT}
                      zoom={index === currentIndex ? zoom : MIN_ZOOM}
                      onZoomChange={setZoom}
                      onTap={openFullscreen}
                    />
                  </SafeView>
                </SafeView>
              )}
              onViewableItemsChanged={onViewableItemsChanged}
              viewabilityConfig={viewabilityConfig}
              initialNumToRender={1}
              maxToRenderPerBatch={2}
              windowSize={3}
              getItemLayout={(_, index) => ({
                length: ITEM_FULL_LENGTH,
                offset: ITEM_FULL_LENGTH * index,
                index,
              })}
              removeClippedSubviews={Platform.OS === "android"}
            />

            {/* arrows / index / share */}
            {imagesForList.length > 1 && (
              <>
                <Pressable
                  onPress={handlePrev}
                  disabled={currentIndex === 0}
                  style={[styles.arrow, { left: 8, opacity: currentIndex === 0 ? 0.35 : 1 }]}
                >
                  <Text style={styles.arrowText}>‹</Text>
                </Pressable>

                <Pressable
                  onPress={handleNext}
                  disabled={currentIndex === imagesForList.length - 1}
                  style={[styles.arrow, { right: 8, opacity: currentIndex === imagesForList.length - 1 ? 0.35 : 1 }]}
                >
                  <Text style={styles.arrowText}>›</Text>
                </Pressable>

              </>
            )}
          </Animated.View>
        )}
      </SafeView>

      {/* Toolbar below the image: Share | zoom | counter (never covers the artwork) */}
      {imagesForList.length > 0 && (
        <View style={styles.toolbar}>
          <View style={styles.toolbarSide}>
            <Pressable onPress={onPressShare} style={styles.shareButton} accessibilityRole="button">
              <Text style={styles.shareText}>Share</Text>
            </Pressable>
          </View>
          <ZoomControls zoom={zoom} onChange={setZoom} />
          <View style={[styles.toolbarSide, styles.toolbarRight]}>
            {imagesForList.length > 1 && (
              <SafeView style={styles.indexBadge}>
                <Text style={styles.indexBadgeText}>
                  {currentIndex + 1} / {imagesForList.length}
                </Text>
              </SafeView>
            )}
          </View>
        </View>
      )}

      {/* Description below images */}
      <SafeView style={styles.descriptionArea}>
        <ScrollView style={{ maxHeight: 140 }} showsVerticalScrollIndicator>
          <Text style={styles.descriptionText}>{description || "No description available."}</Text>
        </ScrollView>
      </SafeView>

      {/* Fullscreen Modal */}
      <Modal visible={fullscreenOpen} animationType="fade" onRequestClose={closeFullscreen} transparent={false}>
        <SafeView style={styles.fullscreenHeader}>
          <Pressable
            onPress={closeFullscreen}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Close fullscreen"
            style={styles.headerBack}
          >
            <Ionicons name="close" size={28} color="#fff" />
          </Pressable>
          <Text style={styles.fullscreenTitle}>{name}</Text>
          <SafeView style={{ width: 40 }} />
        </SafeView>

        <View
          style={styles.fullscreenContent}
          onLayout={(e) => {
            const { width: w, height: h } = e.nativeEvent.layout;
            if (!fsSize || fsSize.w !== w || fsSize.h !== h) setFsSize({ w, h });
          }}
        >
          {fsSize && (
            <FlatList
              ref={fsListRef}
              data={imagesForList}
              keyExtractor={(it, idx) => `${idx}-${it}`}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={fsIndex}
              getItemLayout={(_, index) => ({ length: fsSize.w, offset: fsSize.w * index, index })}
              scrollEventThrottle={32}
              onScroll={(e) => {
                const i = Math.round(e.nativeEvent.contentOffset.x / fsSize.w);
                if (i !== fsIndex && i >= 0 && i < imagesForList.length) setFsIndex(i);
              }}
              renderItem={({ item, index }) => (
                <View style={{ width: fsSize.w, height: fsSize.h, alignItems: "center", justifyContent: "center", backgroundColor: "#000" }}>
                  <ZoomableImage
                    uri={item}
                    width={fsSize.w}
                    height={fsSize.h}
                    zoom={index === fsIndex ? fsZoom : MIN_ZOOM}
                    onZoomChange={setFsZoom}
                  />
                </View>
              )}
            />
          )}

          {imagesForList.length > 1 && (
            <>
              <Pressable
                onPress={() => goToFullscreenIndex(fsIndex - 1)}
                disabled={fsIndex === 0}
                accessibilityRole="button"
                accessibilityLabel="Previous image"
                style={[styles.arrow, { left: 8, opacity: fsIndex === 0 ? 0.35 : 1 }]}
              >
                <Text style={styles.arrowText}>‹</Text>
              </Pressable>
              <Pressable
                onPress={() => goToFullscreenIndex(fsIndex + 1)}
                disabled={fsIndex === imagesForList.length - 1}
                accessibilityRole="button"
                accessibilityLabel="Next image"
                style={[styles.arrow, { right: 8, opacity: fsIndex === imagesForList.length - 1 ? 0.35 : 1 }]}
              >
                <Text style={styles.arrowText}>›</Text>
              </Pressable>
            </>
          )}
        </View>

        <View style={styles.toolbar}>
          <View style={styles.toolbarSide} />
          <ZoomControls zoom={fsZoom} onChange={setFsZoom} />
          <View style={[styles.toolbarSide, styles.toolbarRight]}>
            {imagesForList.length > 1 && (
              <SafeView style={styles.indexBadge}>
                <Text style={styles.indexBadgeText}>
                  {fsIndex + 1} / {imagesForList.length}
                </Text>
              </SafeView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEPS = [1, 1.5, 2, 3, 4];
const useNativeDriver = Platform.OS !== "web";

const nextZoomIn = (z: number) => ZOOM_STEPS.find((s) => s > z + 0.01) ?? MAX_ZOOM;
const nextZoomOut = (z: number) =>
  [...ZOOM_STEPS].reverse().find((s) => s < z - 0.01) ?? MIN_ZOOM;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

type PanBox = { zoom: number; width: number; height: number; aspect: number | null };

/**
 * Keep a zoomed image from being dragged past its own edges.
 * Uses the artwork's real shape (resizeMode "contain" leaves black bars), so you
 * can only drag as far as the artwork actually overflows the frame.
 */
const clampPan = (p: { x: number; y: number }, b: PanBox) => {
  let shownW = b.width;
  let shownH = b.height;
  if (b.aspect) {
    if (b.aspect > b.width / b.height) shownH = b.width / b.aspect;
    else shownW = b.height * b.aspect;
  }
  const maxX = Math.max(0, (shownW * b.zoom - b.width) / 2);
  const maxY = Math.max(0, (shownH * b.zoom - b.height) / 2);
  return { x: clamp(p.x, -maxX, maxX), y: clamp(p.y, -maxY, maxY) };
};

/** [ − ] 100% [ + ] zoom bar. */
function ZoomControls({ zoom, onChange }: { zoom: number; onChange: (z: number) => void }) {
  return (
    <View style={styles.zoomControls}>
      <CircleIconButton
        icon="remove"
        label="Zoom out"
        onPress={() => onChange(nextZoomOut(zoom))}
        disabled={zoom <= MIN_ZOOM + 0.01}
      />
      <Text style={styles.zoomLevel} accessibilityLiveRegion="polite">
        {Math.round(zoom * 100)}%
      </Text>
      <CircleIconButton
        icon="add"
        label="Zoom in"
        onPress={() => onChange(nextZoomIn(zoom))}
        disabled={zoom >= MAX_ZOOM - 0.01}
      />
    </View>
  );
}

/**
 * ZoomableImage - controlled zoom (buttons / double-tap / pinch on native),
 * and drag-to-pan while zoomed in (mouse or finger).
 */
function ZoomableImage({
  uri,
  width,
  height,
  zoom,
  onZoomChange,
  onTap,
}: {
  uri: string;
  width: number;
  height: number;
  zoom: number;
  onZoomChange: (z: number) => void;
  onTap?: () => void;
}) {
  const baseScale = useRef(new Animated.Value(zoom)).current;
  const pinchScale = useRef(new Animated.Value(1)).current;
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const panOffset = useRef({ x: 0, y: 0 });
  const [aspect, setAspect] = useState<number | null>(null); // artwork width / height
  const live = useRef<PanBox>({ zoom, width, height, aspect }); // latest values for gesture callbacks
  const doubleTapRef = useRef<number | null>(null);
  const lastDragEnd = useRef(0); // web fires a click after a mouse drag; ignore it

  useEffect(() => {
    let active = true;
    Image.getSize(
      uri,
      (w, h) => active && w > 0 && h > 0 && setAspect(w / h),
      () => {} // unknown shape: fall back to the frame size
    );
    return () => {
      active = false;
    };
  }, [uri]);

  // Animate to the new zoom level and keep the pan inside the new bounds.
  useEffect(() => {
    live.current = { zoom, width, height, aspect };
    Animated.timing(baseScale, { toValue: zoom, duration: 200, useNativeDriver }).start(() => {
      pinchScale.setValue(1);
    });
    const next = clampPan(panOffset.current, live.current);
    panOffset.current = next;
    Animated.timing(pan, { toValue: next, duration: 200, useNativeDriver }).start();
  }, [zoom, width, height, aspect, baseScale, pinchScale, pan]);

  const panResponder = useMemo(() => {
    const shouldPan = (_: unknown, g: { dx: number; dy: number }) =>
      live.current.zoom > MIN_ZOOM + 0.01 && (Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3);
    const target = (g: { dx: number; dy: number }) =>
      clampPan({ x: panOffset.current.x + g.dx, y: panOffset.current.y + g.dy }, live.current);
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: shouldPan,
      onMoveShouldSetPanResponder: shouldPan,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => pan.setValue(target(g)),
      onPanResponderRelease: (_, g) => {
        panOffset.current = target(g);
        lastDragEnd.current = Date.now();
      },
      onPanResponderTerminate: (_, g) => {
        panOffset.current = target(g);
        lastDragEnd.current = Date.now();
      },
    });
  }, [pan]);

  const onPinchEvent = Animated.event<PinchGestureHandlerGestureEvent>(
    [{ nativeEvent: { scale: pinchScale } }],
    { useNativeDriver }
  );

  const onPinchStateChange = (event: PinchGestureHandlerStateChangeEvent) => {
    if (event.nativeEvent.oldState === GHState.ACTIVE) {
      const newScale = clamp(live.current.zoom * event.nativeEvent.scale, MIN_ZOOM, MAX_ZOOM);
      baseScale.setValue(newScale);
      pinchScale.setValue(1);
      onZoomChange(newScale);
    }
  };

  const animatedScale = Animated.multiply(baseScale, pinchScale);
  const zoomed = zoom > MIN_ZOOM + 0.01;

  const handlePress = (_e?: GestureResponderEvent) => {
    const now = Date.now();
    if (now - lastDragEnd.current < 300) return; // this "click" was the end of a drag
    const last = doubleTapRef.current ?? 0;

    // Double tap: toggle between 100% and 200%.
    if (now - last < 300) {
      onZoomChange(live.current.zoom > 1.1 ? MIN_ZOOM : 2);
      doubleTapRef.current = null;
      return;
    }

    doubleTapRef.current = now;

    setTimeout(() => {
      if (doubleTapRef.current === now) {
        doubleTapRef.current = null;
        // Single tap: reset if zoomed, otherwise open fullscreen (when allowed).
        if (live.current.zoom > MIN_ZOOM + 0.01) {
          onZoomChange(MIN_ZOOM);
          return;
        }
        onTap?.();
      }
    }, 320);
  };

  const content = (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        { width, height, alignItems: "center", justifyContent: "center", overflow: "hidden" },
        // Web: let a zoomed image take touch drags instead of the page scrolling.
        Platform.OS === "web" && ({ touchAction: zoomed ? "none" : "auto" } as any),
      ]}
    >
      <Pressable
        onPress={handlePress}
        style={[
          { width, height, alignItems: "center", justifyContent: "center" },
          Platform.OS === "web" && ({ cursor: zoomed ? "grab" : "pointer" } as any),
        ]}
      >
        <Animated.Image
          source={{ uri }}
          style={[
            {
              width: width ?? 100,
              height: height ?? 100,
              transform: [
                { translateX: pan.x },
                { translateY: pan.y },
                { scale: animatedScale },
              ],
            } as any,
          ]}
          resizeMode="contain"
          onError={(e) => {
            console.warn("Image load error:", e.nativeEvent?.error);
          }}
        />
      </Pressable>
    </Animated.View>
  );

  if (Platform.OS === "web") return content;

  return (
    <PinchGestureHandler onGestureEvent={onPinchEvent} onHandlerStateChange={onPinchStateChange}>
      {content}
    </PinchGestureHandler>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: "#000",
  },
  centered: {
    flex: 1,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { color: "#fff" },

  header: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  headerBack: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerBackText: { color: "#fff", fontSize: 14 },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "700", flex: 1, textAlign: "center" },

  cardArea: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#000",
  },

  cardFull: {
    width: "100%",
    height: "100%",
    borderRadius: 0,
    overflow: "hidden",
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
  },

  card: {
    width: "100%",
    height: "100%",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#111",
    justifyContent: "center",
    alignItems: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.25,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
      },
      android: {
        elevation: 6,
      },
    }),
  },

  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
  },

  arrow: {
    position: "absolute",
    top: "45%",
    zIndex: 30,
    padding: 12,
  },
  arrowText: {
    color: "#fff",
    fontSize: 48,
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: -1, height: 1 },
    textShadowRadius: 10
  },
  indexBadge: {
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 12,
  },
  indexBadgeText: { color: "#fff", fontSize: 12 },
  shareButton: {
    backgroundColor: "rgba(255,255,255,0.06)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  shareText: { color: "#fff", fontSize: 13 },

  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: "#000",
  },
  toolbarSide: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  toolbarRight: {
    justifyContent: "flex-end",
  },
  zoomControls: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    borderRadius: 24,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    zIndex: 35,
  },
  zoomLevel: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
    minWidth: 44,
    textAlign: "center",
  },

  descriptionArea: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderTopColor: "#222",
    borderTopWidth: 1,
    backgroundColor: "#000",
  },
  descriptionText: {
    color: "#ddd",
    fontSize: 14,
    lineHeight: 20,
  },

  fullscreenHeader: {
    height: 56,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "space-between",
    flexDirection: "row",
    paddingHorizontal: 12,
  },
  fullscreenClose: { color: "#fff", fontSize: 22 },
  fullscreenTitle: { color: "#fff", fontSize: 16, fontWeight: "600" },
  fullscreenContent: { flex: 1, backgroundColor: "#000" },
});
