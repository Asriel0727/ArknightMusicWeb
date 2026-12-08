<template>
  <main class="story-page" :class="{ 'archive-console': screen !== 'player', 'film-archive': isFilmArchive, 'episode-console': screen === 'episodes', 'player-console': screen === 'player' }" @pointerdown.capture="unlockMemorySound" @keydown.capture="unlockMemorySound" @wheel.capture="unlockMemorySound">
    <header class="story-heading">
      <div>
        <p v-if="screen === 'player'" class="eyebrow">{{ localize(activeCollection?.label) }}</p>
        <h1 ref="screenHeading" tabindex="-1">{{ screen === 'player' ? localize(manifest?.title || selectedStory?.title) : screen === 'episodes' ? localize(activeCollection?.label) : labels.archive }}</h1>
      </div>
      <span v-if="screen === 'episodes'" class="episode-section-label">{{ labels.episodeSegments }}</span>
      <div v-if="isFilmArchive" class="view-switch" role="group" :aria-label="labels.view"><button v-for="mode in ['banner', 'sequence']" :key="mode" type="button" :class="{ active: viewMode === mode }" :aria-pressed="viewMode === mode" @click="viewMode = mode">{{ labels.views[mode] }}</button></div>
      <div v-if="screen !== 'player'" ref="archiveTools" class="heading-actions console-utilities" @keydown.esc.stop.prevent="closeArchiveTools(true)">
        <button v-if="screen === 'episodes'" class="archive-back" type="button" @click="returnToCollections">← {{ labels.backToCollections }}</button>
        <details class="console-audio" name="archive-tools">
          <summary :aria-label="consoleLabels.audio" :title="consoleLabels.audio"><i class="fas" :class="audioEnabled ? 'fa-volume-up' : 'fa-volume-mute'" aria-hidden="true"></i><span class="utility-indicator" :class="{ enabled: audioEnabled }" aria-hidden="true"></span></summary>
          <div class="console-audio-panel">
            <button type="button" :aria-label="audioEnabled ? labels.audioOn : labels.audioOff" :title="audioEnabled ? labels.audioOn : labels.audioOff" :aria-pressed="!audioEnabled" @click="toggleAudio"><i class="fas" :class="audioEnabled ? 'fa-volume-up' : 'fa-volume-mute'" aria-hidden="true"></i></button>
            <input v-model.number="audioVolume" type="range" min="0" max="1" step=".01" :aria-label="mediaLabels.volume">
          </div>
        </details>
        <button v-if="progressImportCount" type="button" :disabled="progressSyncing" @click="importGuestProgress">{{ t('storyProgress.import', { count: progressImportCount }) }}</button>
      </div>
      <div v-else ref="playerUtilities" class="heading-actions player-utilities" @keydown.esc.stop.prevent="closePlayerUtilities(true)">
        <button type="button" @click="returnToEpisodes">← {{ labels.backToEpisodes }}</button>
        <details class="player-sync-menu">
          <summary :class="{ 'needs-attention': progressStorageFailed || ['expired', 'offline', 'unavailable', 'error'].includes(progressStatus) }"><span class="console-status-light" aria-hidden="true"></span>{{ t('storyProgress.title') }}</summary>
          <section class="story-progress-sync player-popover" :aria-label="t('storyProgress.title')">
            <div><strong v-if="progressOwner">{{ t('storyProgress.account', { name: authState.session?.user?.loginKey || progressOwner }) }}</strong><span role="status">{{ t('storyProgress.' + progressStatus) }}</span><span v-if="progressStorageFailed" class="progress-storage-warning">{{ t('storyProgress.storageFailed') }}</span></div>
            <button v-if="!progressOwner || progressStatus === 'expired'" type="button" @click="emit('sign-in')">{{ t('storyProgress.signIn') }}</button>
            <button v-if="progressOwner" type="button" :disabled="progressSyncing" @click="syncReadingProgress(true)">{{ t('storyProgress.retry') }}</button>
            <button v-if="progressImportCount" type="button" :disabled="progressSyncing" @click="importGuestProgress">{{ t('storyProgress.import', { count: progressImportCount }) }}</button>
          </section>
        </details>
        <a :href="manifest?.sourcePage || selectedStory?.sourcePage" target="_blank" rel="noopener noreferrer">PRTS ↗</a>
        <details class="player-credits">
          <summary>{{ mediaLabels.credits }}</summary>
          <div class="player-popover"><p>{{ labels.note }}</p></div>
        </details>
      </div>
    </header>

    <Transition name="archive-screen" mode="out-in">
    <div :key="screen" class="archive-screen">
    <section v-if="catalog.length && screen !== 'player'" class="story-library" :class="[`view-${viewMode}`, { 'collection-browser': isCollectionBrowser }]" :aria-label="labels.selectStory">
      <div ref="projectionControls" class="projection-controls" @keydown.esc.stop.prevent="closeFilters(true)">
      <div class="archive-toolbar">
        <div v-if="!isFilmArchive && screen !== 'episodes'" class="view-switch" role="group" :aria-label="labels.view"><button v-for="mode in ['banner', 'sequence']" :key="mode" type="button" :class="{ active: viewMode === mode }" :aria-pressed="viewMode === mode" @click="viewMode = mode">{{ labels.views[mode] }}</button></div>
        <button v-if="screen === 'collections' && viewMode !== 'sequence' && lastOpened" type="button" class="filter-toggle" @click="openLibraryStory(lastOpened)">
          {{ labels.continueReading }} →
        </button>

        <span v-if="screen === 'episodes'">{{ completedCount }} / {{ groupStories.length }} {{ labels.read }}</span>
        <label v-if="screen === 'episodes'" class="episode-phase"><select v-model="selectedPhase" :aria-label="labels.phase"><option value="">{{ labels.allPhases }}</option><option v-for="phase in phases" :key="phase" :value="phase">{{ labels.phases[phase] }}</option></select></label>
        <label v-if="screen === 'episodes' || viewMode !== 'sequence'" class="console-search"><i class="fas fa-search" aria-hidden="true"></i><input v-if="screen === 'collections'" v-model="search" type="search" :placeholder="isOperatorBrowser ? operatorSearchLabel : labels.search" :aria-label="isOperatorBrowser ? operatorSearchLabel : labels.search"><input v-else v-model="episodeSearch" type="search" :placeholder="labels.searchEpisodes" :aria-label="labels.searchEpisodes"></label>
        <button v-if="isCollectionBrowser" class="filter-toggle" type="button" :class="{ 'has-filters': refinementCount > 0 }" :aria-expanded="advancedFilters" aria-controls="console-advanced-filters" @click="advancedFilters = !advancedFilters"><i class="fas fa-sliders-h" aria-hidden="true"></i>{{ consoleLabels.filters }}<span v-if="refinementCount" class="filter-count">{{ refinementCount }}</span><i class="fas fa-chevron-down" :class="{ expanded: advancedFilters }" aria-hidden="true"></i></button>
      </div>
      <div v-if="isCollectionBrowser" class="active-filter-strip" :aria-label="filterLabels.applied">
        <span v-if="!activeFilterChips.length">{{ filterLabels.noFilters }}</span>
        <button v-for="chip in activeFilterChips" :key="chip.key" type="button" :aria-label="`${filterLabels.remove}: ${chip.label}`" @click="clearFilter(chip.key)">{{ chip.label }} <span aria-hidden="true">×</span></button>
        <button v-if="activeFilterChips.length" type="button" @click="resetRefinements">{{ consoleLabels.reset }}</button>
      </div>
      <div class="library-heading">
        <div><span class="eyebrow">{{ screen === 'collections' ? labels.selectCollectionStep : labels.selectEpisodeStep }}</span><p>{{ screen === 'collections' ? labels.collectionNames : localize(activeCollection?.label) }} <span>{{ screen === 'collections' ? filteredCollections.length : groupStories.length }}</span></p></div>
        <span class="archive-hint">{{ screen === 'collections' ? labels.chooseCollection : labels.chooseEpisode }}</span>
      </div>
      <div v-if="viewMode === 'sequence' && guideTrail.length" class="guide-tools">
        <button v-if="guideTrail.length" type="button" @click="returnToGuide">← {{ labels.returnGuide }} · {{ localize(guideTrail[guideTrail.length - 1].group) }}</button>
      </div>
      <Transition name="filter-reveal"><div v-if="screen === 'collections' && viewMode !== 'sequence' && advancedFilters" id="console-advanced-filters" class="library-filters advanced-filters" role="region" :aria-label="consoleLabels.filters">
        <label v-if="typeOptions.length" class="console-filter"><span>{{ labels.category }}</span><select v-model="selectedType"><option value="">{{ labels.allCategories }}</option><option v-for="type in typeOptions" :key="type.id" :value="type.id">{{ categoryLabel(type.id) }}</option></select></label>
        <label v-if="['main', 'events'].includes(selectedCategory) && sections.length > 1" class="console-filter"><span>{{ selectedCategory === 'main' ? filterLabels.act : labels.section }}</span><select v-model="selectedSection"><option value="">{{ labels.allSections }}</option><option v-for="section in sections" :key="section" :value="section">{{ localize(section) }}</option></select></label>
        <label v-if="selectedCategory === 'events'" class="console-filter"><span>{{ labels.series }}</span><select v-model="selectedLine"><option value="">{{ labels.allSeries }}</option><option v-for="line in availableLines" :key="line.id" :value="line.id">{{ localize(line.name) }}</option></select></label>
        <label class="console-filter"><span>{{ browserLabels.progress }}</span><select v-model="operatorReadFilter"><option value="">{{ consoleLabels.all }}</option><option value="unfinished">{{ browserLabels.unfinished }}</option><option value="complete">{{ browserLabels.complete }}</option></select></label>
        <div class="filter-panel-actions"><button v-if="refinementCount" type="button" class="filter-reset" @click="resetRefinements">{{ consoleLabels.reset }}</button><button type="button" class="filter-done" @click="closeFilters(true)">{{ labels.done }}</button></div>
      </div></Transition>
      <div v-if="screen === 'episodes' && viewMode === 'sequence'" class="reading-route">
        <button v-if="activeGuideNode" type="button" class="guide-context" :title="labels.currentGuide" @click="showGuide(readingLineId, activeCollection.group)">{{ localize(readingLineName) }} ↗</button>
        <div v-if="activeRoute.length" class="episode-reading-guide" :aria-label="labels.storyLines">
          <div class="episode-storyline-strip">
            <span class="episode-storyline-label">
              <strong>{{ labels.storyLines }}</strong>
              <small>{{ labels.order }}</small>
            </span>
            <nav class="episode-storyline-nav" :aria-label="labels.lineOrder">
              <template v-for="(node, index) in activeRoute" :key="`${index}-${node.group}`">
                <span v-if="index" class="route-arrow" aria-hidden="true">{{ node.independent ? '·' : '→' }}</span>
                <button type="button" :disabled="!findCollection(node.group)" :class="{ current: node.group === activeCollection.group, intersection: node.intersection }" @click="openCollection(findCollection(node.group))">
                  {{ localize(node.group) }}<small v-if="node.intersection">{{ labels.intersection }}</small>
                </button>
              </template>
            </nav>
          </div>
        </div>
      </div>
      <p v-if="viewMode !== 'sequence' && (!isCollectionBrowser || selectedSection)" class="archive-breadcrumb">{{ screen === 'episodes' ? categoryLabel(activeCollection?.category) : selectedCategory ? categoryLabel(selectedCategory) : labels.allCategories }}<template v-if="screen === 'collections' && selectedSection"> / {{ localize(selectedSection) }}</template><template v-if="screen === 'episodes'"> / {{ localize(activeCollection?.label) }}</template><template v-if="screen === 'episodes' && selectedPhase"> / {{ labels.phases[selectedPhase] }}</template></p>
      </div>
      <div class="story-line-layout" :class="{ 'with-line-rail': screen === 'collections', 'episode-layout': screen === 'episodes' }">
      <nav v-if="isOperatorBrowser" class="story-line-rail operator-index" :aria-label="browserLabels.allOperators">
        <button type="button" class="operator-index-back" @click="selectedCategory = ''">← {{ labels.category }}</button>
        <button v-for="(operator, index) in filteredCollections" :key="operator.key" type="button" :aria-pressed="rackIndex === index" @click="seekRack(index)">
          <img v-if="operator.operatorPortrait" :src="root + operator.operatorPortrait" alt="" loading="lazy" @error="$event.target.hidden = true">
          <span><strong>{{ localize(operator.label) }}</strong><small>{{ operatorCompletedCount(operator) }} / {{ operator.count }} {{ labels.read }}</small></span>
        </button>
        <p v-if="!filteredCollections.length">{{ labels.noResults }}</p>
      </nav>
      <nav v-else-if="isCollectionBrowser" class="story-line-rail category-reel-rail" :aria-label="labels.category">
        <button v-for="category in categoryReels" :key="category.id" type="button" :aria-pressed="selectedCategory === category.id" :class="{ 'reel-retracting': pendingReadingLine === `category:${category.id}` }" @click="selectCategoryReel(category.id, $event.currentTarget)">
          <span class="story-reel-film"><img v-if="category.cover" :src="coverPath(category.cover)" alt="" loading="lazy"><span class="story-line-caption"><small>{{ category.count }} {{ category.id === 'operator' ? browserLabels.operators : labels.collections }}</small><strong>{{ category.label }}</strong></span></span>
          <span class="story-line-reel" aria-hidden="true"><i class="story-reel-canister"></i></span>
        </button>
      </nav>
      <TransitionGroup v-if="screen === 'collections' && viewMode === 'sequence'" tag="nav" name="story-line-list" class="story-line-rail" :aria-label="labels.storyLines">
        <button v-for="line in availableReadingLines" :key="line.id" type="button"
          :class="{ 'reel-retracting': pendingReadingLine === line.id }"
          @click="selectReadingLine(line.id, $event.currentTarget)">
          <span class="story-reel-film">
            <img v-if="lineCover(line)" :src="coverPath(lineCover(line))" alt="" loading="lazy">
            <span class="story-line-caption"><small>{{ line.id }}</small><strong>{{ localize(line.name) }}</strong></span>
          </span>
          <span class="story-line-reel" aria-hidden="true"><i class="story-reel-canister"></i></span>
        </button>
      </TransitionGroup>
      <div v-if="screen === 'collections'" ref="storyReelReaderElement" class="story-reel-reader" :class="{ loaded: (isCollectionBrowser || readingLineId) && reelReaderState !== 'inserting' }" aria-hidden="true">
        <span class="story-reel-reader-shell">
          <span class="story-reel-reader-slot"><i class="story-reel-canister"></i></span>
          <i class="story-reel-reader-latch"></i>
          <span class="story-reel-reader-controls"><i class="story-reel-reader-aperture"></i><i class="story-reel-reader-grille"></i></span>
        </span>
      </div>
      <div v-if="rackEntries.length" class="story-rack-shell">
        <div ref="rackElement" class="story-rack" :class="{ dragging: rackDragging, moving: rackAnimating }" :style="{ '--film-position': `${-rackIndex * rackStep + rackDragOffset}px` }" tabindex="0" role="region" aria-roledescription="carousel" :aria-label="labels.selectStory"
          @keydown.left.prevent="moveRack(-1, true)" @keydown.right.prevent="moveRack(1, true)" @keydown.home.prevent="seekRack(0)" @keydown.end.prevent="seekRack(rackEntries.length - 1)" @keydown.enter.self.prevent="activateRackCard(rackIndex)" @keydown.space.self.prevent="activateRackCard(rackIndex)"
          @pointerdown="beginRackDrag" @pointermove="dragRack" @pointerup="endRackDrag" @pointercancel="cancelRackDrag" @pointerleave="leaveRack" @lostpointercapture="lostRackCapture" @dragstart.prevent @wheel="wheelRack" @click.capture="guardRackClick">
          <Transition name="ambient-fade" mode="out-in"><img v-if="rackActive" :key="rackActive.key" class="rack-ambient" :src="coverPath(rackActive.cover)" alt="" aria-hidden="true" @error="event => { event.target.style.visibility = 'hidden'; }"></Transition>
          <div class="rack-horizon" aria-hidden="true"></div>
          <div class="film-perforations film-perforations-top" aria-hidden="true"></div><div class="film-perforations film-perforations-bottom" aria-hidden="true"></div>
          <div class="story-rack-content">
          <div class="rack-line-label">{{ localize(viewMode === 'sequence' ? rackActive?.act || activeCollection?.label : rackActive?.lineName || activeCollection?.lineName) }}</div>
          <button v-for="item in visibleRackEntries" :key="item.key" type="button" class="rack-card" :class="{ active: item.index === rackIndex, 'rack-bridge': item.isBridge }" :style="rackCardStyle(item.index)" :tabindex="item.index === rackIndex ? 0 : -1" :aria-label="localize(item.label)" @keydown.enter.stop.prevent="activateRackCard(item.index)" @keydown.space.stop.prevent="activateRackCard(item.index)" @click="activateRackCard(item.index)">
            <span class="rack-art" :class="{ 'operator-portrait': item.operatorPortrait }"><img :src="item.operatorPortrait ? root + item.operatorPortrait : coverPath(item.cover)" :data-original-src="item.cover" :data-story-cover="coverPath(item.cover)" alt="" draggable="false" :loading="Math.abs(item.index - rackIndex) <= 1 ? 'eager' : 'lazy'" decoding="async" @error="handleCoverError"><span class="rack-number">{{ item.orderLabel }}</span></span>
            <span class="rack-caption"><small>{{ localize(item.subtitle) }}</small><strong>{{ localize(item.label) }}</strong><span v-if="screen === 'episodes'" class="reading-status" :class="{ read: completedStories[item.id] }">{{ completedStories[item.id] ? '✓ ' + labels.read : labels.unread }}</span><span v-if="screen === 'collections' && !item.missing" class="collection-open">{{ item.count }} {{ item.categoryEntry ? (item.id === 'operator' ? browserLabels.operators : labels.collections) : labels.stories }}</span><span class="rack-open">{{ item.categoryEntry ? browserLabels.browseCategory : item.missing ? labels.notCollected : screen === 'collections' ? labels.browseEpisodes : labels.playStory }} <span v-if="!item.missing" aria-hidden="true">→</span></span></span>
          </button>
          </div>
        </div>
      </div>
      <div v-else-if="screen === 'collections' && viewMode === 'sequence' && !readingLineId" class="story-rack story-rack-standby">
        <div class="film-perforations film-perforations-top" aria-hidden="true"></div>
        <p>{{ reelSelectionHint }}</p>
        <div class="film-perforations film-perforations-bottom" aria-hidden="true"></div>
      </div>
      <p v-else class="library-empty">{{ labels.noResults }}</p>
      </div>
      <div class="archive-source-note">
        <div class="archive-sync-note">
        <div class="console-status" :class="{ 'needs-attention': progressStorageFailed || ['expired', 'offline', 'unavailable', 'error'].includes(progressStatus) }" :aria-label="t('storyProgress.title')">
          <span class="console-status-light" aria-hidden="true"></span>
          <span v-if="progressOwner">{{ t('storyProgress.account', { name: authState.session?.user?.loginKey || progressOwner }) }}</span>
          <span role="status">{{ t('storyProgress.' + progressStatus) }}</span>
          <span v-if="progressStorageFailed" class="progress-storage-warning">{{ t('storyProgress.storageFailed') }}</span>
        </div>
        <button v-if="!progressOwner || progressStatus === 'expired'" type="button" @click="emit('sign-in')">{{ t('storyProgress.signIn') }}</button>
        <button v-else type="button" :disabled="progressSyncing" @click="syncReadingProgress(true)">{{ t('storyProgress.retry') }}</button>
        </div>
        <a href="https://prts.wiki/w/剧情一览" target="_blank" rel="noopener noreferrer">{{ consoleLabels.source }} <span aria-hidden="true">↗</span></a>
      </div>
    </section>

    <template v-if="screen === 'player'">
    <p v-if="translationNotice" class="translation-notice" role="status">{{ translationNotice }}</p>
    <div v-if="error" class="story-message" role="alert">{{ error }}</div>
    <div v-else-if="!frame" class="story-message" role="status">{{ labels.loading }}</div>
    <section v-else class="story-shell" :aria-label="labels.storyStage">
      <div class="stage-wrap" :class="{ 'video-mode': frame.type === 'video' }">
      <div class="story-overlay-controls">
        <button type="button" :aria-label="mediaLabels.log" :aria-expanded="logOpen" aria-controls="story-log" @click.stop="openLog">LOG</button>
        <button type="button" class="story-skip" :aria-label="summaryLabels.skip" :disabled="frame.type === 'end'" @click.stop="openSkip()">SKIP</button>
      </div>
      <div class="story-stage" :class="{ grayscale: frame.state.grayscale }" @click="advance">
        <div ref="sceneCamera" class="scene-camera">
        <img v-if="backgroundPreview(frame.state.background)" class="scene-backdrop scene-preview" :src="backgroundPreview(frame.state.background)" alt="" aria-hidden="true" decoding="async">
        <img v-if="frame.state.background && assetPath(frame.state.background)" class="scene-backdrop"
          :key="`background-${frame.state.background}`"
          :src="assetPath(frame.state.background)" :data-original-src="originalAssetPath(frame.state.background)" alt="" aria-hidden="true" fetchpriority="high" decoding="async" @error="handleSceneImageError">
        <img v-if="frame.state.image && assetPath(frame.state.image)" class="scene-image"
          :key="`image-${frame.state.image}`"
          :src="assetPath(frame.state.image)" :data-original-src="originalAssetPath(frame.state.image)" alt="" aria-hidden="true" fetchpriority="high" decoding="async" @error="handleSceneImageError">
        <div class="scene-vignette"></div>
        <div class="portrait-row" aria-hidden="true">
          <template v-for="portrait in frame.state.portraits" :key="portrait.slot">
            <StoryPortrait v-if="portraitVisual(portrait.name)" class="portrait" :class="[`portrait-${portrait.slot}`, { subdued: portrait.dimmed }]" :visual="portraitVisual(portrait.name)"/>
            <StoryPortrait v-else-if="assetPath(portrait.name)" class="portrait" :class="[`portrait-${portrait.slot}`, { subdued: portrait.dimmed }]" :visual="{ baseUrl: assetPath(portrait.name), fallbackUrl: originalAssetPath(portrait.name) }"/>
          </template>
        </div>
        </div>
        <div v-if="frame.state.shade" class="scene-shade" :style="shadeStyle"></div>
        <video ref="sceneVideo" v-if="frame.type === 'video' && videoPath(frame.videoId)" :key="`${selectedStoryId}-${frame.command?.line}-${videoAttempt}`" class="scene-video"
          :src="videoPath(frame.videoId)" :muted="!audioEnabled" controls autoplay playsinline preload="metadata"
          @loadedmetadata="applyVideoVolume" @error="videoFailed = true" @playing="videoFailed = false" @ended="advanceVideo" @click.stop @keydown.stop></video>
      </div>

      <div class="story-dialogue-panel">
        <div v-if="frame.type === 'dialogue'" class="dialogue-box" @click="advance">
          <span class="speaker">{{ localize(frame.speaker) || labels.narrator }}</span>
          <p>{{ visibleText }}<span v-if="isTyping" class="cursor" aria-hidden="true">▍</span></p>
          <span class="continue-hint">{{ labels.continue }} ›</span>
        </div>
        <div v-else-if="frame.type === 'decision'" class="decision-box">
          <p>{{ labels.choose }}</p>
          <button v-for="option in frame.options" :key="option.value" type="button"
            @click="choose(option.value)">{{ localize(option.label) }}</button>
        </div>
        <div v-else-if="frame.type === 'video'" class="end-box">
          <p>{{ videoFailed ? mediaLabels.videoFailed : videoPath(frame.videoId) ? mediaLabels.videoHint : mediaLabels.videoMissing }}</p>
          <button v-if="videoFailed" type="button" @click="videoFailed = false; videoAttempt++">{{ mediaLabels.retry }}</button>
          <a v-if="videoFailed || !videoPath(frame.videoId)" :href="manifest.sourcePage" target="_blank" rel="noopener noreferrer">PRTS ↗</a>
          <button type="button" @click="advanceVideo">{{ labels.next }} →</button>
        </div>
        <div v-else class="end-box">
          <h2>{{ labels.finished }}</h2>
          <button type="button" @click="openEnding">{{ mediaLabels.continueChoice }}</button>
        </div>
      </div>
      </div>

      <footer class="story-controls">
        <span class="story-line-progress">{{ frame.command?.line || commandCount }} / {{ commandCount }}</span>
        <div class="player-volume-control" role="group" :aria-label="consoleLabels.audio">
          <button class="player-mute" type="button" :aria-label="audioEnabled ? labels.audioOn : labels.audioOff" :title="audioEnabled ? labels.audioOn : labels.audioOff" :aria-pressed="!audioEnabled" @click="toggleAudio"><i class="fas" :class="audioEnabled ? 'fa-volume-up' : 'fa-volume-mute'" aria-hidden="true"></i></button>
          <input v-model.number="audioVolume" type="range" min="0" max="1" step=".01" :aria-label="mediaLabels.volume">
        </div>
      </footer>
      <p v-if="audioEnabled && audioProblem" class="story-note" role="status">
        {{ mediaLabels[audioProblem] }} <button type="button" @click="retryAudio">{{ audioProblem === 'blocked' ? mediaLabels.enable : mediaLabels.retry }}</button>
      </p>
    </section>
    </template>
    <div v-else-if="catalogError" class="story-message" role="alert">{{ catalogError }}</div>
    <div v-else-if="!catalog.length" class="story-message" role="status">{{ labels.loading }}</div>
    </div>
    </Transition>
  </main>
  <Teleport to="body">
    <dialog ref="skipDialog" class="story-log-dialog story-ending-dialog" aria-labelledby="story-skip-title" @cancel.prevent="closeSkip" @close="resetSkip" @click.capture="guardSkipClick" @keydown.capture="guardSkipKey">
      <header><h2 id="story-skip-title" tabindex="-1">{{ summaryLabels.title }}</h2><button type="button" @click="closeSkip">{{ mediaLabels.close }}</button></header>
      <p class="story-log-title">{{ localize(manifest?.title || selectedStory?.title) }}</p>
      <div class="story-summary-text" aria-live="polite" :aria-busy="summaryStatus === 'loading'">
        <p>{{ summaryStatus === 'ready' ? summaryText : summaryLabels[summaryStatus] }}</p>
        <button v-if="summaryStatus === 'failed'" type="button" @click="loadCurrentSummary">{{ summaryLabels.retry }}</button>
      </div>
      <p>{{ summaryLabels.prompt }}</p>
      <div class="ending-actions">
        <button type="button" @click="closeSkip">{{ summaryLabels.resume }}</button>
        <button class="ending-primary" type="button" @click="confirmSkip">{{ summaryLabels.confirm }}<strong>{{ skipTarget ? summaryLabels.next : summaryLabels.back }}</strong></button>
      </div>
    </dialog>
    <dialog ref="endingDialog" class="story-log-dialog story-ending-dialog" aria-labelledby="story-ending-title" @click.capture="guardEndingClick" @keydown.capture="guardEndingKey" @cancel.prevent="closeEnding" @close="resetEndingGuard">
      <header><h2 id="story-ending-title" tabindex="-1">{{ labels.finished }}</h2><button type="button" :disabled="!endingArmed" @click="closeEnding">{{ mediaLabels.close }}</button></header>
      <p class="story-log-title">{{ localize(manifest?.title || selectedStory?.title) }}</p>
      <p>{{ mediaLabels.continueChoice }}</p>
      <section class="story-summary-text" aria-live="polite" :aria-busy="summaryStatus === 'loading'">
        <h3>{{ summaryLabels.title }}</h3>
        <p>{{ summaryStatus === 'ready' ? summaryText : summaryLabels[summaryStatus] }}</p>
        <button v-if="summaryStatus === 'failed'" type="button" @click="loadCurrentSummary">{{ summaryLabels.retry }}</button>
      </section>
      <div class="ending-actions">
        <button v-if="nextStory" class="ending-primary" type="button" :disabled="!endingArmed" @click="closeEnding(); selectStoryId(nextStory.id)">{{ labels.nextStory }} →<strong>{{ localize(nextStory.title) }}</strong></button>
        <button v-else-if="nextGuideNode" class="ending-primary" type="button" :disabled="!endingArmed" @click="closeEnding(); showGuide(readingLineId, nextGuideNode.group)">{{ labels.continueGuide }} →<strong>{{ localize(nextGuideNode.label) }}</strong></button>
        <button type="button" :disabled="!endingArmed" @click="closeEnding(); returnToEpisodes()">← {{ labels.backToEpisodes }}</button>
        <button type="button" :disabled="!endingArmed" @click="closeEnding(); restart()">{{ labels.restart }}</button>
      </div>
    </dialog>
    <dialog id="story-log" ref="logDialog" class="story-log-dialog" aria-labelledby="story-log-title" @cancel.prevent="closeLog" @close="logOpen = false" @click="dismissLogBackdrop">
      <header><h2 id="story-log-title">{{ mediaLabels.log }}</h2><button type="button" @click="closeLog">{{ mediaLabels.close }}</button></header>
      <p class="story-log-title">{{ localize(manifest?.title || selectedStory?.title) }}</p>
      <div class="story-log-entries" tabindex="0" :aria-label="mediaLabels.log">
        <p v-if="!storyLog.length">{{ mediaLabels.emptyLog }}</p>
        <article v-for="(entry, index) in storyLog" :key="index" :class="{ choice: entry.kind === 'choice', current: entry.line === frame?.command?.line }">
          <strong>{{ entry.kind === 'choice' ? mediaLabels.choice : localize(entry.speaker) || labels.narrator }}</strong>
          <p>{{ localize(entry.text) }}</p>
        </article>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { authState } from '../services/auth.js';
import { useStoryReadingProgress } from '../services/storyReadingProgress.js';
import { normalizeChineseMusicText } from '../utils/s2tApiText.js';
import { loadLocalizedStory } from '../services/storyLocalizations.js';
import { loadStorySummary } from '../services/storySummaries.js';
import { storySummaryMessages } from '../i18n/storySummaryMessages.js';
import { storyMediaMessages } from '../i18n/storyMediaMessages.js';
import { createMemorySound } from '../utils/storyMemorySound.js';
import StoryPortrait from './StoryPortrait.vue';
import { resolveStoryPortrait } from '../utils/storyPortraits.js';
import { createStoryRunner, parseStoryScript } from '../utils/storyScript.js';
import { classifyStory, storyCategories, storyGroupLabel } from '../utils/storyCatalog.js';
import { prtsThumbnailUrl, fillStoryCoverFallbacks, storyCoverPlaceholder } from '../utils/storyImages.js';
import { archiveStory, compareStoryOrder } from '../utils/storyArchive.js';
import { collectionFamily, buildReadingRoute, readingGuideSource } from '../utils/storyReadingOrder.js';

const { locale, t } = useI18n();
const mediaLabels = computed(() => storyMediaMessages[locale.value] || storyMediaMessages.en);
const summaryLabels = computed(() => storySummaryMessages[locale.value] || storySummaryMessages.en);
const emit = defineEmits(['sign-in']);
const consoleLabels = computed(() => ({
  'zh-TW': { audio: '音效設定', more: '更多選項', source: '劇情資料來源・PRTS 劇情一覽', filters: '篩選', all: '全部', otherCategories: '其他類型', reset: '重設篩選' },
  'zh-CN': { audio: '音效设置', more: '更多选项', source: '剧情资料来源・PRTS 剧情一览', filters: '筛选', all: '全部', otherCategories: '其他类型', reset: '重置筛选' },
  ja: { audio: '音声設定', more: 'その他のオプション', source: 'ストーリー出典・PRTS ストーリー一覧', filters: '絞り込み', all: 'すべて', otherCategories: 'その他の種類', reset: '絞り込みをリセット' },
}[locale.value] || { audio: 'Audio settings', more: 'More options', source: 'Story source · PRTS Story Index', filters: 'Filters', all: 'All', otherCategories: 'More types', reset: 'Reset filters' }));
const archiveTools = ref(null);
const playerUtilities = ref(null);
function closePlayerUtilities(restoreFocus = false) {
  for (const element of playerUtilities.value?.querySelectorAll('details[open]') || []) {
    element.open = false;
    if (restoreFocus) element.querySelector('summary')?.focus();
  }
}
function closeArchiveTools(restoreFocus = false) {
  archiveTools.value?.querySelectorAll('details[open]').forEach(details => {
    details.open = false;
    if (restoreFocus) details.querySelector('summary')?.focus();
  });
}
function dismissArchiveTools(event) {
  if (!playerUtilities.value?.contains(event.target)) closePlayerUtilities();
  if (!archiveTools.value?.contains(event.target)) closeArchiveTools();
  if (advancedFilters.value && !projectionControls.value?.contains(event.target)) closeFilters();
}
const copies = {
  'zh-TW': { title: '劇情', subtitle: '明日方舟 · 劇情演出', loading: '正在載入本地劇情…', narrator: '旁白', continue: '點擊或按空白鍵繼續', choose: '選擇回應', finished: '劇情結束', battle: '可以重新播放或選擇其他劇情。', restart: '重新播放', previous: '上一句', next: '下一句', audioOn: '🔊 音效開啟', audioOff: '🔇 開啟音效', videoHint: '影片播放完畢後繼續。', selectStory: '選擇劇情', note: '劇情及素材出處：明日方舟／PRTS。劇本與已匯入影音由本站載入，未匯入素材可能連線至 PRTS；部分表情與鏡頭指令仍未完整重現。' },
  'zh-CN': { title: '剧情', subtitle: '明日方舟 · 剧情演出', loading: '正在载入本地剧情…', narrator: '旁白', continue: '点击或按空格键继续', choose: '选择回应', finished: '剧情结束', battle: '可以重新播放或选择其他剧情。', restart: '重新播放', previous: '上一句', next: '下一句', audioOn: '🔊 音效开启', audioOff: '🔇 开启音效', videoHint: '视频播放完毕后继续。', selectStory: '选择剧情', note: '剧情及素材出处：明日方舟／PRTS。剧本与已导入影音由本站加载，未导入素材可能连接至 PRTS；部分表情与镜头指令仍未完整重现。' },
  en: { title: 'Story', subtitle: 'Arknights · story stage', loading: 'Loading local story…', narrator: 'Narration', continue: 'Click or press Space to continue', choose: 'Choose a response', finished: 'Story complete', battle: 'Restart or choose another story.', restart: 'Restart', previous: 'Previous', next: 'Next', audioOn: '🔊 Audio on', audioOff: '🔇 Enable audio', videoHint: 'Continue after the video.', selectStory: 'Select story', note: 'Story and art: Arknights / PRTS. Scripts and imported media load locally; remaining media may stream from PRTS; some expression and camera commands are not yet reproduced.' },
  ja: { title: 'ストーリー', subtitle: 'アークナイツ・ストーリー演出', loading: 'ローカルストーリーを読み込み中…', narrator: 'ナレーション', continue: 'クリックまたはスペースキーで続ける', choose: '回答を選択', finished: 'ストーリー完了', battle: '最初から再生するか、別のストーリーを選択できます。', restart: '最初から再生', previous: '前へ', next: '次へ', audioOn: '🔊 音声オン', audioOff: '🔇 音声を有効にする', videoHint: '動画の後に続きます。', selectStory: 'ストーリーを選択', note: 'ストーリーと素材：アークナイツ／PRTS。台本はローカルのスナップショットから読み込みます。追加の画像と音声は必要に応じてPRTSから読み込みます。一部の動画・表情・カメラ演出はまだ再現されていません。' },
};
const labels = computed(() => copies[locale.value] || copies.en);
Object.assign(copies['zh-TW'], { archive: '劇情典藏', search: '搜尋劇情、章節、干員…', category: '劇情類型', chapter: '章節', allCategories: '全部類型', allChapters: '全部章節', stories: '篇劇情', pauseReel: 'Ⅱ 暫停膠捲', playReel: '▶ 播放膠捲', previousReel: '上一卷', nextReel: '下一卷', noResults: '沒有符合條件的劇情。', unavailable: '這篇劇情暫時無法載入，可由上方連結前往 PRTS 閱讀。', note: '劇情及素材出處：明日方舟／PRTS。劇本文本由本地快照載入，新增劇情的圖片與音訊依需要從 PRTS 載入；部分影片、表情與鏡頭演出尚未完整重現。' });
Object.assign(copies['zh-CN'], { archive: '剧情典藏', search: '搜索剧情、章节、干员…', category: '剧情类型', chapter: '章节', allCategories: '全部类型', allChapters: '全部章节', stories: '篇剧情', pauseReel: 'Ⅱ 暂停胶卷', playReel: '▶ 播放胶卷', previousReel: '上一卷', nextReel: '下一卷', noResults: '没有符合条件的剧情。', unavailable: '这篇剧情暂时无法载入，可由上方链接前往 PRTS 阅读。', note: '剧情及素材出处：明日方舟／PRTS。剧本文本由本地快照加载，新增剧情的图片与音频按需从 PRTS 加载；部分视频、表情与镜头演出尚未完整重现。' });
Object.assign(copies.en, { archive: 'Story archive', search: 'Search stories, chapters, operators…', category: 'Story type', chapter: 'Chapter', allCategories: 'All types', allChapters: 'All chapters', stories: 'stories', pauseReel: 'Ⅱ Pause reel', playReel: '▶ Play reel', previousReel: 'Previous reel', nextReel: 'Next reel', noResults: 'No matching stories.', unavailable: 'This story is currently unavailable. Open the PRTS link above to read it.', note: 'Story and art: Arknights / PRTS. Scripts are local snapshots; additional images and audio load from PRTS on demand. Some videos, expressions and camera effects are not yet reproduced.' });
copies['zh-TW'].externalVideo = '這段影片請前往 PRTS 觀看，觀看後可繼續下一段。';
copies['zh-CN'].externalVideo = '这段视频请前往 PRTS 观看，观看后可继续下一段。';
copies.en.externalVideo = 'Watch this video on PRTS, then continue to the next scene.';
Object.assign(copies['zh-TW'], { archiveHint: '依分類選擇你的下一段故事', section: '子分類', allSections: '全部子分類', allChapters: '全部章節／活動', allOperators: '全部干員', phase: '劇情段落', allPhases: '全部段落', previousReel: '上一頁', nextReel: '下一頁', phases: { before: '行動前', after: '行動後', node: '故事段落', branch: '分支結局', entry: '序曲' } });
Object.assign(copies['zh-CN'], { archiveHint: '按分类选择你的下一段故事', section: '子分类', allSections: '全部子分类', allChapters: '全部章节／活动', allOperators: '全部干员', phase: '剧情段落', allPhases: '全部段落', previousReel: '上一页', nextReel: '下一页', phases: { before: '行动前', after: '行动后', node: '故事段落', branch: '分支结局', entry: '序曲' } });
Object.assign(copies.en, { archiveHint: 'Browse your next story by category', section: 'Subcategory', allSections: 'All subcategories', allChapters: 'All chapters / events', allOperators: 'All operators', phase: 'Story segment', allPhases: 'All segments', previousReel: 'Previous page', nextReel: 'Next page', phases: { before: 'Before operation', after: 'After operation', node: 'Story segment', branch: 'Branch ending', entry: 'Prologue' } });
Object.assign(copies['zh-TW'], { chooseCollection: '先選活動名稱或章節名稱，再選擇劇情段落。', chooseEpisode: '選擇一段劇情，進入獨立演出畫面。', collectionNames: '活動／章節目錄', collections: '個活動／章節', browseEpisodes: '查看劇情段落', search: '搜尋活動名稱、章節名稱、干員…', searchEpisodes: '搜尋此章節的劇情段落…', backToEpisodes: '返回劇情段落', backToCollections: '返回活動／章節目錄' });
Object.assign(copies['zh-CN'], { chooseCollection: '先选活动名称或章节名称，再选择剧情段落。', chooseEpisode: '选择一段剧情，进入独立演出画面。', collectionNames: '活动／章节目录', collections: '个活动／章节', browseEpisodes: '查看剧情段落', search: '搜索活动名称、章节名称、干员…', searchEpisodes: '搜索本章节的剧情段落…', backToEpisodes: '返回剧情段落', backToCollections: '返回活动／章节目录' });
Object.assign(copies.en, { chooseCollection: 'Choose an event or chapter, then select a story segment.', chooseEpisode: 'Select a story to open the performance screen.', collectionNames: 'Events / chapters', collections: 'events / chapters', browseEpisodes: 'Browse stories', search: 'Search event names, chapter names, operators…', searchEpisodes: 'Search stories in this chapter…', backToEpisodes: 'Back to stories', backToCollections: 'Back to events / chapters' });
const root = `${import.meta.env.BASE_URL}story/`;
Object.assign(copies['zh-TW'], { view: '檢視方式', views: { grid: '▦ 封面', list: '☷ 清單', sequence: '◇ 觀看順序' }, sort: '排序方式', lineOrder: '樂章順序', releaseOrder: '實裝順序', nameOrder: '名稱排序', storyLines: '故事線', allLines: '全部故事線', order: '觀看順序', orderNote: '編號固定，不隨搜尋或段落篩選變動。', gameOrder: '依遊戲段落順序', catalogOrder: '遊戲排序優先；其餘依章節代碼排列，分支另列。', read: '已讀', unread: '未讀', baseArt: '基礎全身立繪', nextStory: '下一段劇情', previousStory: '上一段劇情', intersection: '故事線交點' });
Object.assign(copies['zh-CN'], { view: '查看方式', views: { grid: '▦ 封面', list: '☷ 列表', sequence: '◇ 观看顺序' }, sort: '排序方式', lineOrder: '乐章顺序', releaseOrder: '实装顺序', nameOrder: '名称排序', storyLines: '故事线', allLines: '全部故事线', order: '观看顺序', orderNote: '编号固定，不随搜索或段落筛选变化。', gameOrder: '按游戏段落顺序', catalogOrder: '游戏排序优先；其余按章节代码排列，分支另列。', read: '已读', unread: '未读', baseArt: '基础全身立绘', nextStory: '下一段剧情', previousStory: '上一段剧情', intersection: '故事线交点' });
Object.assign(copies.en, { view: 'View', views: { grid: '▦ Covers', list: '☷ List', sequence: '◇ Reading order' }, sort: 'Sort', lineOrder: 'Story line order', releaseOrder: 'Release order', nameOrder: 'Name', storyLines: 'Story lines', allLines: 'All story lines', order: 'Reading order', orderNote: 'Numbers stay fixed when you search or filter.', gameOrder: 'Game segment order', catalogOrder: 'Game order first; remaining stories by chapter code, branches separate.', read: 'Read', unread: 'Unread', baseArt: 'Base full illustration', nextStory: 'Next story', previousStory: 'Previous story', intersection: 'Story line intersection' });
function storedPreference(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function savePreference(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Reading works when storage is disabled. */ } }
const savedView = storedPreference('story-archive-view-v3', 'sequence');
copies['zh-TW'].views = { banner: '分類瀏覽', sequence: '故事線' };
copies['zh-CN'].views = { banner: '分类浏览', sequence: '故事线' };
copies.en.views = { banner: 'Browse categories', sequence: 'Story lines' };
copies['zh-TW'].episodeSegments = '劇情段落';
copies['zh-CN'].episodeSegments = '剧情段落';
copies.en.episodeSegments = 'Story segments';
Object.assign(copies['zh-TW'], { series: '故事線／系列', allSeries: '全部故事線／系列', readingPath: '選擇閱讀路徑', routeBasis: '依章節與樂章交點編排，穿插相關活動。這是閱讀建議，並非故事內年代排序。', readBefore: '前一篇', readAfter: '下一篇', routeStart: '從這裡開始', routeEnd: '本路徑結束', relatedRoute: '查看這篇所屬的完整路徑', notCollected: '尚未收錄', segmentNote: '依本章段落順序閱讀；行動前、行動後及幕間各自保留位置。', branchNote: '此段為分支內容。請先讀同章主要段落，再依分支閱讀；列表位置不代表所有分支連續發生。' });
Object.assign(copies['zh-CN'], { series: '故事线／系列', allSeries: '全部故事线／系列', readingPath: '选择阅读路径', routeBasis: '按章节与乐章交点编排，穿插相关活动。这是阅读建议，并非故事内年代排序。', readBefore: '前一篇', readAfter: '下一篇', routeStart: '从这里开始', routeEnd: '本路径结束', relatedRoute: '查看这篇所属的完整路径', notCollected: '尚未收录', segmentNote: '按本章段落顺序阅读；行动前、行动后及幕间各自保留位置。', branchNote: '此段为分支内容。请先读同章主要段落，再按分支阅读；列表位置不代表所有分支连续发生。' });
Object.assign(copies.en, { series: 'Story line / series', allSeries: 'All story lines / series', readingPath: 'Reading route', routeBasis: 'A reading guide following chapter order and story-line intersections, with related events inserted. Not an in-world timeline.', readBefore: 'Previous', readAfter: 'Next', routeStart: 'Start here', routeEnd: 'End of route', relatedRoute: 'Explore the full related route', notCollected: 'Not collected yet', segmentNote: 'Follow chapter segment order, including before/after operation and interludes.', branchNote: 'This is a branch. Read the main chapter first; separate branches do not necessarily occur consecutively.' });
copies['zh-TW'].swipeHint = '短距離左右拖曳或使用滾輪 · 點選中央封面進入';
copies['zh-CN'].swipeHint = '短距离左右拖动或使用滚轮 · 点击中央封面进入';
copies.en.swipeHint = 'Short drags or mouse wheel · Open the center cover';
Object.assign(copies['zh-TW'], { refine: '進階篩選', playStory: '開始觀看' });
Object.assign(copies['zh-CN'], { refine: '进阶筛选', playStory: '开始观看' });
Object.assign(copies.en, { refine: 'Refine', playStory: 'Watch story' });

Object.assign(copies['zh-TW'], { routeBasis: '左右依站閱讀；跨線前置另列。章內依段落順序，系列選讀不強制先後。', extraContext: '建議補充', extraContextNote: '先補充相關人物背景，再接本篇；這是導讀建議，不是必須完成的解鎖條件。', returnGuide: '回到原閱讀位置', resumeGuide: '接續未讀', routeStation: '閱讀站', readFirst: '讀這篇之前，先補齊', continueGuide: '接下來讀', branchReading: '讀完後可延伸的故事線', relatedReading: '同系列選讀', currentGuide: '目前閱讀路徑', guideSource: '關聯來源：PRTS 曲譜；導讀文字為本站編排' });
Object.assign(copies['zh-CN'], { routeBasis: '左右按站阅读；跨线前置另列。章内按段落顺序，系列选读不强制先后。', extraContext: '建议补充', extraContextNote: '先补充相关人物背景，再接本篇；这是导读建议，不是必须完成的解锁条件。', returnGuide: '回到原阅读位置', resumeGuide: '接续未读', routeStation: '阅读站', readFirst: '读这一篇之前，先补齐', continueGuide: '接下来读', branchReading: '读完后可延伸的故事线', relatedReading: '同系列选读', currentGuide: '当前阅读路径', guideSource: '关联来源：PRTS 曲谱；导读文字为本站编排' });
Object.assign(copies.en, { routeBasis: 'Follow the route sideways. Cross-line prerequisites are listed separately; anthology entries are optional.', extraContext: 'Recommended background', extraContextNote: 'Read this for additional character context. This is reading advice, not an unlock requirement.', returnGuide: 'Return to reading position', resumeGuide: 'Continue unread stories', routeStation: 'Route stop', readFirst: 'Read these before starting', continueGuide: 'Read next', branchReading: 'Related routes to explore afterward', relatedReading: 'Another standalone story', currentGuide: 'Current reading route', guideSource: 'Connections: PRTS Score; reading guidance curated by this site' });
const advancedFilters = ref(false);
const projectionControls = ref(null);
function closeFilters(restoreFocus = false) {
  advancedFilters.value = false;
  if (restoreFocus) projectionControls.value?.querySelector('[aria-controls="console-advanced-filters"]')?.focus();
}
copies['zh-TW'].allCollections = '全部活動／章節／干員';
copies['zh-CN'].allCollections = '全部活动／章节／干员';
copies.en.allCollections = 'All events / chapters / operators';
copies['zh-TW'].progressNote = '已讀進度只記錄在這個瀏覽器；播放到段落結束後自動標記。';
copies['zh-CN'].progressNote = '已读进度仅保存在此浏览器；播放到段落结尾后自动标记。';
copies.en.progressNote = 'Reading progress is saved in this browser when you reach the end of a story.';
Object.assign(copies['zh-TW'], { continueReading: '接續閱讀', done: '完成', selectCollectionStep: '01 / 選擇章節或活動', selectEpisodeStep: '02 / 選擇劇情', storyStage: '劇情演出' });
Object.assign(copies['zh-CN'], { continueReading: '继续阅读', done: '完成', selectCollectionStep: '01 / 选择章节或活动', selectEpisodeStep: '02 / 选择剧情', storyStage: '剧情演出' });
Object.assign(copies.en, { continueReading: 'Continue reading', done: 'Done', selectCollectionStep: '01 / SELECT CHAPTER OR EVENT', selectEpisodeStep: '02 / SELECT STORY', storyStage: 'Story stage' });
Object.assign(copies.ja, {
  archive: 'ストーリーアーカイブ', search: 'ストーリー名、章、オペレーターを検索…', category: 'ストーリーの種類', chapter: '章',
  allCategories: 'すべての種類', allChapters: 'すべての章', stories: '件のストーリー', pauseReel: 'Ⅱ ポーズリール', playReel: '▶ リールを再生',
  previousReel: '前のページ', nextReel: '次のページ', noResults: '条件に一致するストーリーはありません。',
  unavailable: 'このストーリーは現在利用できません。上のPRTSリンクからお読みください。', externalVideo: 'この動画はPRTSでご覧ください。視聴後、次のシーンへ進めます。',
  archiveHint: 'カテゴリーから次のストーリーを選択', section: 'サブカテゴリー', allSections: 'すべてのサブカテゴリー', allChapters: 'すべての章／イベント',
  allOperators: 'すべてのオペレーター', phase: 'ストーリー区分', allPhases: 'すべての区分',
  phases: { before: '作戦前', after: '作戦後', node: 'ストーリー区分', branch: '分岐エンディング', entry: 'プロローグ' },
  chooseCollection: 'イベントまたは章を選択してから、ストーリー区分を選択してください。', chooseEpisode: 'ストーリーを選択して、演出画面を開きます。',
  collectionNames: 'イベント／章一覧', collections: '件のイベント／章', browseEpisodes: 'ストーリー区分を見る', search: 'イベント名、章名、オペレーターを検索…',
  searchEpisodes: 'この章のストーリー区分を検索…', backToEpisodes: 'ストーリー区分に戻る', backToCollections: 'イベント／章一覧に戻る',
  view: '表示方法', views: { banner: 'カテゴリーを閲覧', grid: '▦ カバー', list: '☷ リスト', sequence: '◇ 閲覧順' }, sort: '並び順', lineOrder: 'ストーリーライン順',
  releaseOrder: '実装順', nameOrder: '名前順', storyLines: 'ストーリーライン', allLines: 'すべてのストーリーライン', order: '閲覧順',
  orderNote: '検索や絞り込みを行っても番号は変わりません。', gameOrder: 'ゲーム内の区分順', catalogOrder: 'ゲーム内の順序を優先し、残りは章コード順。分岐は別に表示します。',
  read: '読了', unread: '未読', baseArt: '基本全身イラスト', nextStory: '次のストーリー', previousStory: '前のストーリー', intersection: 'ストーリーラインの交点',
  episodeSegments: 'ストーリー区分', series: 'ストーリーライン／シリーズ', allSeries: 'すべてのストーリーライン／シリーズ', readingPath: '閲覧ルート',
  routeBasis: '章の順序とストーリーラインの交点をもとに、関連イベントを組み込んだ閲覧ガイドです。作中の時系列ではありません。',
  readBefore: '前へ', readAfter: '次へ', routeStart: 'ここから開始', routeEnd: 'ルートの終点', relatedRoute: '関連するルート全体を見る', notCollected: '未収録',
  segmentNote: '作戦前・作戦後・幕間を含む、この章の区分順に読んでください。', branchNote: 'これは分岐コンテンツです。先に本章のメイン区分を読み、分岐ごとに進んでください。リスト順はすべての分岐の発生順を示すものではありません。',
  swipeHint: '短く左右にドラッグするか、ホイールを操作 · 中央のカバーをクリックして開く', refine: '詳細な絞り込み', playStory: 'ストーリーを見る',
  extraContext: 'おすすめの補足', extraContextNote: '関連人物の背景を補足できます。閲覧の手引きであり、解放条件ではありません。', returnGuide: '元の閲覧位置に戻る',
  resumeGuide: '未読を続ける', routeStation: 'ルート上の位置', readFirst: '開始前に読むストーリー', continueGuide: '次に読む', branchReading: '読了後に読める関連ストーリーライン',
  relatedReading: '同シリーズの別ストーリー', currentGuide: '現在の閲覧ルート', guideSource: '関連情報：PRTS Score。閲覧ガイドは本サイトが編集しています。',
  allCollections: 'すべてのイベント／章／オペレーター', progressNote: 'このブラウザでストーリーの最後まで再生すると、読了状況が保存されます。',
  continueReading: '続きを読む', done: '完了', selectCollectionStep: '01 / 章またはイベントを選択', selectEpisodeStep: '02 / ストーリーを選択', storyStage: 'ストーリー演出',
});
const viewMode = ref(['banner', 'sequence'].includes(savedView) ? savedView : 'banner');
const collectionSort = ref('line');
const selectedLine = ref('');
const selectedCollectionFilter = ref('');
const readingLineId = ref('');
const isFilmArchive = computed(() => screen.value === 'collections');
const isCollectionBrowser = computed(() => screen.value === 'collections' && viewMode.value === 'banner');
const availableReadingLines = computed(() => (archiveMetadata.value.lines || []).filter(line => line.id !== readingLineId.value));
const reelSelectionHint = computed(() => ({
  'zh-TW': '選擇左側膠捲以開啟章節',
  'zh-CN': '选择左侧胶卷以打开章节',
  ja: '左側のフィルムを選んで章を開く',
  ko: '왼쪽 필름을 선택해 챕터를 여세요',
})[locale.value] || 'Select a reel to open its chapters');
const readingOffset = ref(0);
const archiveMetadata = ref({});
const { completed: completedStories, owner: progressOwner, status: progressStatus, syncing: progressSyncing, storageFailed: progressStorageFailed, importCount: progressImportCount, markCompleted, importGuest: importGuestProgress, sync: syncReadingProgress } = useStoryReadingProgress();
watch(viewMode, value => savePreference('story-archive-view-v3', value));
const screen = ref('collections');
const activeCollection = ref(null);
const catalogError = ref('');
const selectedStoryId = ref('');
const catalog = ref([]);
const selectedStory = computed(() => catalog.value.find(story => story.id === selectedStoryId.value));
const search = ref('');
const episodeSearch = ref('');
const selectedCategory = ref('');
const selectedType = ref('');
const operatorReadFilter = ref('');
const isOperatorBrowser = computed(() => isCollectionBrowser.value && selectedCategory.value === 'operator');
const browserLabels = computed(() => locale.value.startsWith('zh')
  ? { allOperators: '全部幹員', operators: '位幹員', browseCategory: '瀏覽此分類', unfinished: '未讀完', complete: '已讀完', progress: '閱讀狀態', events: '活動故事', gameplay: '玩法劇情', special: '特別收錄' }
  : locale.value === 'ja'
    ? { allOperators: 'すべてのオペレーター', operators: '名のオペレーター', browseCategory: 'この分類を見る', unfinished: '未読了', complete: '読了', progress: '読書状況', events: 'イベントストーリー', gameplay: 'ゲームモードストーリー', special: '特別収録' }
    : { allOperators: 'All operators', operators: 'operators', browseCategory: 'Browse category', unfinished: 'Unfinished', complete: 'Completed', progress: 'Reading progress', events: 'Story events', gameplay: 'Game mode stories', special: 'Special archives' });
// Keep the operator search separate from chapter/event terminology.
const operatorSearchLabels = { 'zh-TW': '搜尋幹員姓名或密錄篇目…', 'zh-CN': '搜索干员姓名或密录篇目…', en: 'Search operator names or records…', ja: 'オペレーター名または秘録を検索…' };
const operatorSearchLabel = computed(() => operatorSearchLabels[locale.value] || operatorSearchLabels.en);
function categoryMatches(category, selected = selectedCategory.value) {
  if (!selected) return true;
  if (selected === 'events') return ['event', 'vignette'].includes(category);
  if (selected === 'gameplay') return ['roguelike', 'reclamation', 'contract'].includes(category);
  if (selected === 'extras') return ['special', 'beta'].includes(category);
  return category === selected;
}
function operatorCompletedCount(collection) { return collection.stories.filter(story => completedStories.value[story.id]).length; }
const selectedSection = ref('');
const selectedGroup = ref('');
const selectedPhase = ref('');
const categories = computed(() => storyCategories.map(category => ({ ...category, count: catalog.value.filter(story => story.archiveCategory === category.id).length })).filter(category => category.count));
const filterLabels = computed(() => locale.value.startsWith('zh')
  ? { applied: '已套用條件', noFilters: '未限定條件', remove: '移除條件', act: '主線篇章', chapter: '章節順序' }
  : locale.value === 'ja'
    ? { applied: '適用中の条件', noFilters: '条件は未指定です', remove: '条件を削除', act: 'メインストーリー章', chapter: '章の順序' }
    : { applied: 'Active filters', noFilters: 'No filters applied', remove: 'Remove filter', act: 'Story arc', chapter: 'Chapter order' });
const typeOptions = computed(() => ['main', 'events', 'operator'].includes(selectedCategory.value) ? [] : categories.value.filter(type => categoryMatches(type.id)));
const activeFilterChips = computed(() => [
  { key: 'type', value: selectedType.value, label: categoryLabel(selectedType.value) },
  { key: 'section', value: selectedSection.value, label: localize(selectedSection.value) },
  { key: 'line', value: selectedLine.value, label: localize(availableLines.value.find(line => line.id === selectedLine.value)?.name || '') },
  { key: 'progress', value: operatorReadFilter.value, label: operatorReadFilter.value === 'complete' ? browserLabels.value.complete : browserLabels.value.unfinished },
].filter(chip => chip.value));
const refinementCount = computed(() => activeFilterChips.value.length);
function clearFilter(key) {
  if (key === 'type') selectedType.value = '';
  if (key === 'section') selectedSection.value = '';
  if (key === 'line') { selectedLine.value = ''; selectedSection.value = ''; }
  if (key === 'progress') operatorReadFilter.value = '';
}
function resetRefinements() {
  selectedType.value = '';
  operatorReadFilter.value = '';
  selectedLine.value = '';
  selectedCollectionFilter.value = '';
  selectedSection.value = '';
}
function categoryLabel(id) { const category = storyCategories.find(category => category.id === id); return category?.labels[locale.value] || category?.labels.en || ''; }
const categoryStories = computed(() => catalog.value.filter(story => categoryMatches(story.archiveCategory) && (!selectedType.value || story.archiveCategory === selectedType.value)));
const sections = computed(() => [...new Set(categoryStories.value.filter(story => !selectedLine.value || collectionFamily({ ...story, category: story.archiveCategory }).id === selectedLine.value).map(story => story.section))]);
const sectionStories = computed(() => categoryStories.value.filter(story => !selectedSection.value || story.section === selectedSection.value));
function groupKey(story) { return `${story.archiveCategory}/${story.archiveCategory === 'beta' ? `${story.section}/` : ''}${story.group}`; }
const allCollections = computed(() => {
  const entries = new Map();
  for (const story of catalog.value) {
    const key = groupKey(story);
    const label = story.archiveCategory === 'beta' ? `${story.section} · ${story.group}` : storyGroupLabel(story);
    if (!entries.has(key)) entries.set(key, { key, group: story.group, label, count: 0, cover: '', operatorPortrait: story.operatorPortrait, category: story.archiveCategory, section: story.section, storyLine: story.storyLine, lineName: story.lineName, collectionOrder: story.collectionOrder, releaseTime: story.releaseTime, stories: [] });
    const collection = entries.get(key);
    collection.count++;
    collection.stories.push(story);
    if (!collection.cover && story.cover) collection.cover = story.cover;
  }
  return [...entries.values()].map(collection => ({ ...collection, stories: collection.stories.sort(compareStoryOrder), orderLabel: collection.collectionOrder == null ? 'ARCHIVE' : `${collection.storyLine === 'MS' ? 'EP' : collection.storyLine} ${String(collection.collectionOrder + (collection.storyLine === 'MS' ? 0 : 1)).padStart(2, '0')}` }));
});
const categoryReels = computed(() => [{ id: '', label: consoleLabels.value.all }, { id: 'main', label: categoryLabel('main') }, { id: 'events', label: browserLabels.value.events }, { id: 'operator', label: categoryLabel('operator') }, { id: 'gameplay', label: browserLabels.value.gameplay }, { id: 'extras', label: browserLabels.value.special }].map(category => {
  const collections = allCollections.value.filter(collection => categoryMatches(collection.category, category.id));
  return { ...category, count: collections.length, cover: collections.find(collection => collection.cover)?.cover || '' };
}));
const availableLines = computed(() => {
  const families = new Map();
  for (const collection of allCollections.value) {
    if (!categoryMatches(collection.category)) continue;
    if (selectedCategory.value === 'events' && !collection.storyLine) continue;
    const family = collectionFamily(collection);
    if (!families.has(family.id)) families.set(family.id, { ...family, count: 0 });
    families.get(family.id).count++;
  }
  return [...families.values()];
});
const readingRoute = computed(() => buildReadingRoute(archiveMetadata.value.lines?.find(line => line.id === readingLineId.value), allCollections.value, archiveMetadata.value.lines || []));
const guideTrail = ref([]);
const readingLineName = computed(() => archiveMetadata.value.lines?.find(line => line.id === readingLineId.value)?.name || '');
function lineCover(line) {
  return allCollections.value.find(collection => collection.storyLine === line.id && collection.cover)?.cover
    || allCollections.value.find(collection => line.groups?.includes(collection.group) && collection.cover)?.cover;
}
const activeGuideNode = computed(() => readingRoute.value.find(node => node.group === activeCollection.value?.group));
const nextGuideNode = computed(() => {
  if (viewMode.value !== 'sequence' || !activeGuideNode.value || activeGuideNode.value.independent) return null;
  return readingRoute.value[readingRoute.value.indexOf(activeGuideNode.value) + 1] || null;
});
function collectionReadLabel(group) {
  const collection = findCollection(group);
  if (!collection) return labels.value.notCollected;
  const count = collection.stories.filter(story => completedStories.value[story.id]).length;
  return count + ' / ' + collection.stories.length + ' ' + labels.value.read;
}
async function showGuide(id, group) {
  if (screen.value === 'player') clearPlayback();
  viewMode.value = 'sequence';
  screen.value = 'collections';
  await nextTick();
  readingLineId.value = id;
  await nextTick();
  readingOffset.value = Math.max(0, readingRackEntries.value.findIndex(node => !node.branchLink && node.group === group));
  focusScreenHeading();
}
function visitGuide(id, group, origin = rackActive.value?.group || activeCollection.value?.group) {
  if (!id) return;
  guideTrail.value.push({ line: readingLineId.value, group: origin });
  showGuide(id, group);
}
function returnToGuide() {
  const previous = guideTrail.value.pop();
  if (previous) showGuide(previous.line, previous.group);
}
const groups = computed(() => {
  const keys = new Set(sectionStories.value.map(groupKey));
  const lineIndex = id => (archiveMetadata.value.lines || []).findIndex(line => line.id === id);
  const nameCompare = (a, b) => localize(a.label).localeCompare(localize(b.label), locale.value, { numeric: true });
  return allCollections.value.filter(collection => keys.has(collection.key) && (!selectedLine.value || collectionFamily(collection).id === selectedLine.value)).sort((a, b) => {
    if (collectionSort.value === 'name' || (collectionSort.value === 'line' && selectedCategory.value === 'operator')) return nameCompare(a, b);
    if (collectionSort.value === 'release') return (a.releaseTime || Number.MAX_SAFE_INTEGER) - (b.releaseTime || Number.MAX_SAFE_INTEGER) || nameCompare(a, b);
    const indexA = lineIndex(a.storyLine), indexB = lineIndex(b.storyLine);
    return (indexA < 0 ? 99 : indexA) - (indexB < 0 ? 99 : indexB) || (a.collectionOrder ?? 999) - (b.collectionOrder ?? 999) || nameCompare(a, b);
  });
});
const filteredCollections = computed(() => {
  const query = search.value.trim().toLowerCase();
  return groups.value.filter(collection => {
    if (operatorReadFilter.value) {
      const complete = operatorCompletedCount(collection) === collection.count;
      if (complete !== (operatorReadFilter.value === 'complete')) return false;
    }
    return (!selectedCollectionFilter.value || collection.key === selectedCollectionFilter.value) && (!query || [collection.label, ...collection.stories.map(story => `${story.title} ${story.group} ${story.page} ${story.storyCode || ''}`)].some(text => text.toLowerCase().includes(query) || localize(text).toLowerCase().includes(query)));
  });
});
const groupStories = computed(() => catalog.value.filter(story => groupKey(story) === selectedGroup.value).sort(compareStoryOrder));
const completedCount = computed(() => groupStories.value.filter(story => completedStories.value[story.id]).length);
const lastOpenedId = ref(storedPreference('story-library-last-opened', ''));
const lastOpened = computed(() => catalog.value.find(story => story.id === lastOpenedId.value));
function openLibraryStory(story) {
  if (screen.value === 'collections') {
    const collection = allCollections.value.find(item => item.key === groupKey(story));
    if (!collection) return;
    openCollection(collection);
  }
  selectStoryId(story.id);
}
function episodeNumber(story) { return String(groupStories.value.findIndex(entry => entry.id === story?.id) + 1).padStart(3, '0'); }
const previousStory = computed(() => groupStories.value[groupStories.value.findIndex(story => story.id === selectedStoryId.value) - 1]);
const nextStory = computed(() => groupStories.value[groupStories.value.findIndex(story => story.id === selectedStoryId.value) + 1]);
const activeRoute = computed(() => readingRoute.value);
function findCollection(group) { return allCollections.value.find(collection => collection.group === group); }
const phases = computed(() => ['before', 'after', 'node', 'branch', 'entry'].filter(phase => groupStories.value.some(story => story.phase === phase)));
const filteredStories = computed(() => {
  const query = episodeSearch.value.trim().toLowerCase();
  return groupStories.value.filter(story => (!selectedPhase.value || story.phase === selectedPhase.value) && (!query || localize(`${story.title} ${storyGroupLabel(story)} ${story.page}`).toLowerCase().includes(query) || `${story.title} ${story.group}`.toLowerCase().includes(query)));
});
const collectionOffset = ref(0);
const reelOffset = ref(0);
const readingRackEntries = computed(() => readingRoute.value.flatMap(node => {
  const makeCard = (link, index) => {
    const collection = findCollection(link.group);
    return {
      ...collection,
      key: `${node.key}:${link.kind}:${index}`,
      group: link.group,
      label: collection?.label || link.group,
      subtitle: link.kind === 'prerequisite' ? labels.value.readFirst : labels.value.relatedRoute,
      act: node.act,
      isBridge: true,
      missing: link.missing || !link.routeId,
      branchLink: link,
      originGroup: node.group,
    };
  };
  return [
    ...node.prerequisites.map(makeCard),
    { ...node, subtitle: node.role },
    ...node.branches.map(makeCard),
  ];
}));
const rackEntries = computed(() => screen.value === 'collections'
  ? viewMode.value === 'sequence' ? readingRackEntries.value
    : !selectedCategory.value && !search.value.trim() && !refinementCount.value
      ? categoryReels.value.filter(category => category.id).map(category => ({ ...category, key: `category:${category.id}`, categoryEntry: true, orderLabel: '', subtitle: labels.value.category }))
      : filteredCollections.value.map(collection => ({ ...collection, subtitle: collection.category === 'operator' ? `${operatorCompletedCount(collection)} / ${collection.count} ${labels.value.read}` : `${collection.orderLabel} · ${categoryLabel(collection.category)}` }))
  : filteredStories.value.map(story => ({ ...story, key: story.id, label: story.title, orderLabel: episodeNumber(story), subtitle: `${story.storyCode || episodeNumber(story)} · ${labels.value.phases[story.phase]}` })));
const rackIndex = computed({
  get: () => screen.value === 'collections' ? viewMode.value === 'sequence' ? readingOffset.value : collectionOffset.value : reelOffset.value,
  set: value => {
    const index = Math.max(0, Math.min(rackEntries.value.length - 1, Math.round(Number(value) || 0)));
    if (screen.value === 'collections' && viewMode.value === 'sequence') readingOffset.value = index;
    else if (screen.value === 'collections') collectionOffset.value = index;
    else reelOffset.value = index;
  },
});
const rackActive = computed(() => rackEntries.value[rackIndex.value]);
const visibleRackEntries = computed(() => rackEntries.value.slice(Math.max(0, rackIndex.value - 3), rackIndex.value + 4).map((entry, index) => ({ ...entry, index: Math.max(0, rackIndex.value - 3) + index })));
const rackElement = ref(null);
const storyReelReaderElement = ref(null);
const reelReaderState = ref('idle');
const pendingReadingLine = ref('');
const reelRetractDuration = 360;
let reelReaderAnimation = null;
let reelReaderFlight = null;
let reelReaderTransitionResolve = null;
let reelReaderTransitionToken = 0;

function clearReelReaderFlight() {
  reelReaderFlight?.remove();
  reelReaderFlight = null;
  reelReaderAnimation = null;
}

function stopReelReaderTransition({ reset = false } = {}) {
  reelReaderTransitionToken += 1;
  reelReaderAnimation?.cancel();
  clearReelReaderFlight();
  reelReaderTransitionResolve?.();
  reelReaderTransitionResolve = null;
  pendingReadingLine.value = '';
  if (reset) reelReaderState.value = 'idle';
}

function animateReelToReader(id, button) {
  stopReelReaderTransition();
  const token = reelReaderTransitionToken;
  reelReaderState.value = 'inserting';

  const sourceReel = button?.querySelector('.story-reel-canister');
  const targetReel = storyReelReaderElement.value?.querySelector('.story-reel-reader-slot .story-reel-canister');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!sourceReel || !targetReel || reduceMotion) {
    reelReaderState.value = 'idle';
    return { token, promise: Promise.resolve() };
  }

  const source = sourceReel.getBoundingClientRect();
  const target = targetReel.getBoundingClientRect();
  pendingReadingLine.value = id;
  button.style.setProperty('--reel-retract-duration', `${reelRetractDuration}ms`);
  const flight = sourceReel.cloneNode(true);
  flight.classList.add('story-reel-flight');
  Object.assign(flight.style, {
    position: 'fixed',
    left: `${source.left}px`,
    top: `${source.top}px`,
    width: `${source.width}px`,
    height: `${source.height}px`,
    margin: '0',
    zIndex: '100',
    pointerEvents: 'none',
    transform: 'none',
  });
  document.body.append(flight);
  reelReaderFlight = flight;

  const deltaX = target.left + target.width / 2 - (source.left + source.width / 2);
  const deltaY = target.top + target.height / 2 - (source.top + source.height / 2);
  const targetScale = target.width / source.width;
  const promise = new Promise(resolve => {
    reelReaderTransitionResolve = resolve;
    flight.style.opacity = '0';
    reelReaderAnimation = flight.animate([
      { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
      { transform: 'translate3d(3px, 0, 0) scale(1)', opacity: 1, offset: .12 },
      { transform: `translate3d(${deltaX - 12}px, ${deltaY}px, 0) scale(${targetScale})`, opacity: 1, offset: .76 },
      { transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(${targetScale})`, opacity: .55 },
    ], { delay: reelRetractDuration, duration: 500, easing: 'cubic-bezier(.16,.8,.22,1)', fill: 'forwards' });

    const finish = () => {
      if (token !== reelReaderTransitionToken) return;
      clearReelReaderFlight();
      reelReaderState.value = 'idle';
      pendingReadingLine.value = '';
      reelReaderTransitionResolve = null;
      resolve();
    };
    reelReaderAnimation.finished.then(finish, finish);
  });

  return { token, promise };
}

async function selectReadingLine(id, button) {
  if (id === readingLineId.value || id === pendingReadingLine.value) return;
  const reelTransition = animateReelToReader(id, button);
  await reelTransition.promise;
  if (reelTransition.token !== reelReaderTransitionToken || !button.isConnected) return;

  const nextFocus = document.activeElement === button
    ? button.nextElementSibling || button.previousElementSibling
    : null;
  readingLineId.value = id;
  guideTrail.value = [];
  if (nextFocus) {
    await nextTick();
    if (document.activeElement === document.body) nextFocus.focus({ preventScroll: true });
  }
}

async function selectCategoryReel(id, button) {
  const key = `category:${id}`;
  if (id === selectedCategory.value || key === pendingReadingLine.value) return;
  const transition = animateReelToReader(key, button);
  await transition.promise;
  if (transition.token !== reelReaderTransitionToken || !button.isConnected) return;
  selectedCategory.value = id;
}

const rackWidth = ref(1000);
const rackStep = computed(() => {
  const isStoryLineRack = screen.value === 'collections';
  const isEpisodeRack = screen.value === 'episodes';
  if (isEpisodeRack) {
    // Episode 卡片已放大到與主頁同級，位移必須以實際卡片寬度計算，避免相鄰卡片重疊。
    const cardWidth = Math.min(720, Math.max(0, rackWidth.value - 40));
    return Math.max(220, cardWidth + 24);
  }
  return isStoryLineRack
    ? Math.max(160, Math.min(720, rackWidth.value - 40) * .94 + 12)
    : Math.max(160, Math.min(390, rackWidth.value * .68));
});
const rackDragging = ref(false);
const rackDragOffset = ref(0);
const rackAnimating = ref(false);
let rackMotionFrame = 0;
let rackDragFrame = 0;
let rackPendingDelta = 0;
let rackMotionTarget = 0;
let rackObserver = null;
let rackPointer = null;
let suppressRackClick = false;
let rackClickTimer = null;
let rackWheelAt = 0;
let rackWheelDelta = 0;
function rackCardStyle(index) {
  const offset = index - rackIndex.value;
  const distance = Math.abs(offset + rackDragOffset.value / rackStep.value);
  return { '--rack-x': `${offset * rackStep.value + rackDragOffset.value}px`, '--rack-scale': 1 - Math.min(1, distance) * .20, '--rack-turn': '0deg', '--rack-depth': '0px', '--rack-brightness': Math.max(.6, 1 - distance * .12), zIndex: 10 - distance };
}
function rackPosition() { return rackIndex.value - rackDragOffset.value / rackStep.value; }
function clampRack(position) { return Math.max(0, Math.min(rackEntries.value.length - 1, position)); }
function setRackPosition(position) {
  rackIndex.value = clampRack(Math.round(position));
  rackDragOffset.value = (rackIndex.value - position) * rackStep.value;
}
function stopRackMotion() {
  cancelAnimationFrame(rackMotionFrame);
  rackMotionFrame = 0;
  rackAnimating.value = false;
}
function seekRack(index) {
  const start = rackPosition();
  const target = clampRack(Math.round(index));
  stopRackMotion();
  rackMotionTarget = target;
  if (Math.abs(target - start) < .001 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setRackPosition(target);
    return;
  }
  rackAnimating.value = true;
  const began = performance.now();
  const duration = Math.min(420, 230 + Math.abs(target - start) * 55);
  function animate(now) {
    const progress = Math.min(1, (now - began) / duration);
    setRackPosition(start + (target - start) * (1 - Math.pow(1 - progress, 3)));
    if (progress < 1) rackMotionFrame = requestAnimationFrame(animate);
    else { setRackPosition(target); stopRackMotion(); }
  }
  rackMotionFrame = requestAnimationFrame(animate);
}
function moveRack(direction, focus = false) {
  unlockMemorySound();
  seekRack((rackAnimating.value ? rackMotionTarget : rackIndex.value) + direction);
  if (focus) rackElement.value?.focus({ preventScroll: true });
}
function scrubRack(event) { unlockMemorySound(); cancelRackDrag(); setRackPosition(clampRack(Number(event.target.value))); }
function activateRackCard(index) {
  unlockMemorySound();
  if (suppressRackClick) return;
  if (index !== rackIndex.value) { seekRack(index); return; }
  const entry = rackActive.value;
  if (!entry || entry.missing) return;
  if (entry.categoryEntry) { selectedCategory.value = entry.id; return; }
  if (entry.branchLink) {
    visitGuide(entry.branchLink.routeId, entry.group, entry.originGroup);
    return;
  }
  if (viewMode.value === 'sequence' && screen.value === 'collections' && entry.isBridge && entry.relatedLine) {
    visitGuide(entry.relatedLine, entry.group, entry.group);
    return;
  }
  if (screen.value === 'collections') openCollection(entry.collectionKey ? allCollections.value.find(collection => collection.key === entry.collectionKey) : entry);
  else selectStoryId(entry.id);
}
function beginRackDrag(event) {
  unlockMemorySound();
  if (!event.isPrimary || event.button !== 0) return;
  stopRackMotion();
  clearTimeout(rackClickTimer);
  suppressRackClick = false;
  rackPointer = { id: event.pointerId, origin: event.clientX, start: rackPosition(), lastX: event.clientX, lastTime: performance.now(), velocity: 0, gain: event.pointerType === 'mouse' ? 3.2 : 1.6, element: event.currentTarget };
}
function flushRackDrag() {
  cancelAnimationFrame(rackDragFrame);
  rackDragFrame = 0;
  if (!rackPendingDelta) return;
  const position = rackPosition() - rackPendingDelta / rackStep.value;
  const bounded = clampRack(position);
  setRackPosition(bounded + Math.max(-.16, Math.min(.16, (position - bounded) * .25)));
  rackPendingDelta = 0;
}
function dragRack(event) {
  if (!rackPointer || rackPointer.id !== event.pointerId) return;
  if (event.pointerType === 'mouse' && event.buttons === 0) { cancelRackDrag(); return; }
  const pointer = rackPointer;
  if (!rackDragging.value && Math.abs(event.clientX - pointer.origin) < 6) return;
  if (!rackDragging.value) { rackDragging.value = true; pointer.element.setPointerCapture(event.pointerId); }
  suppressRackClick = true;
  const now = performance.now();
  const delta = (event.clientX - pointer.lastX) * pointer.gain;
  pointer.velocity = pointer.velocity * .6 + delta / Math.max(8, now - pointer.lastTime) * .4;
  pointer.lastX = event.clientX; pointer.lastTime = now;
  rackPendingDelta += delta;
  if (!rackDragFrame) rackDragFrame = requestAnimationFrame(flushRackDrag);
}
function finishRackDrag(cancelled) {
  const pointer = rackPointer;
  if (!pointer) return;
  flushRackDrag();
  rackPointer = null;
  const dragged = rackDragging.value;
  rackDragging.value = false;
  if (pointer.element.hasPointerCapture(pointer.id)) pointer.element.releasePointerCapture(pointer.id);
  if (!cancelled) {
    const velocity = performance.now() - pointer.lastTime < 100 ? pointer.velocity : 0;
    let target = Math.round(rackPosition() - Math.max(-1.5, Math.min(1.5, velocity * 140 / rackStep.value)));
    // A deliberate short swipe advances one cover even without a fast release.
    const travel = pointer.lastX - pointer.origin;
    if (dragged && Math.abs(travel) >= 22 && target === Math.round(pointer.start)) target -= Math.sign(travel);
    seekRack(target);
  }
  if (suppressRackClick) rackClickTimer = window.setTimeout(() => { suppressRackClick = false; }, 250);
}
function endRackDrag() { finishRackDrag(false); }
function cancelRackDrag() {
  finishRackDrag(true);
  stopRackMotion();
  cancelAnimationFrame(rackDragFrame);
  rackDragFrame = 0;
  rackPendingDelta = 0;
  rackDragOffset.value = 0;
}
function lostRackCapture() { if (rackPointer) cancelRackDrag(); }
function leaveRack(event) { if (rackPointer && event.pointerType === 'mouse' && !rackDragging.value) cancelRackDrag(); }
function guardRackClick(event) { if (suppressRackClick) { event.preventDefault(); event.stopPropagation(); suppressRackClick = false; } }
function wheelRack(event) {
  if (event.ctrlKey || rackPointer || !rackEntries.value.length) return;
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  if (!delta) return;
  event.preventDefault(); event.stopPropagation();
  const now = performance.now();
  if (now - rackWheelAt < 110) return;
  if (now - rackWheelAt > 500 || Math.sign(delta) !== Math.sign(rackWheelDelta)) rackWheelDelta = 0;
  rackWheelDelta += delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rackWidth.value : 1);
  if (Math.abs(rackWheelDelta) < 30) return;
  moveRack(Math.sign(rackWheelDelta)); rackWheelDelta = 0; rackWheelAt = now;
}
watch(rackElement, element => {
  rackObserver?.disconnect();
  if (!element) return;
  rackWidth.value = element.clientWidth;
  rackObserver = new ResizeObserver(entries => { rackWidth.value = entries[0].contentRect.width; });
  rackObserver.observe(element);
}, { flush: 'post' });
watch([screen, search, episodeSearch, selectedCategory, selectedSection, selectedLine, selectedCollectionFilter, collectionSort, selectedPhase, readingLineId, viewMode], cancelRackDrag);
watch([screen, viewMode], () => {
  closeFilters();
  closePlayerUtilities();
  stopReelReaderTransition({ reset: true });
});
watch(readingLineId, () => { readingOffset.value = 0; });
watch(viewMode, () => {
  reelOffset.value = 0;
  if (viewMode.value === 'sequence') {
    if (screen.value !== 'collections' && activeCollection.value?.storyLine) readingLineId.value = activeCollection.value.storyLine;
    else if (selectedLine.value.startsWith('line:')) readingLineId.value = selectedLine.value.slice(5);
  }
});
let prtsVariables = {};
const thumbnailIndex = ref({});
const originalImages = new Set();
watch(selectedCategory, () => { resetRefinements(); collectionSort.value = 'line'; selectedGroup.value = ''; selectedPhase.value = ''; search.value = ''; closeFilters(); });
watch(selectedType, () => { selectedLine.value = ''; selectedSection.value = ''; });
watch(selectedLine, () => { selectedSection.value = ''; selectedCollectionFilter.value = ''; });
watch(selectedSection, () => { selectedCollectionFilter.value = ''; selectedGroup.value = ''; selectedPhase.value = ''; });
watch(selectedGroup, () => { selectedPhase.value = ''; });
watch([search, selectedCategory, selectedType, selectedSection, selectedLine, selectedCollectionFilter, collectionSort, operatorReadFilter], () => { cancelRackDrag(); collectionOffset.value = 0; });
watch([episodeSearch, selectedGroup, selectedPhase], () => { reelOffset.value = 0; });
function coverPath(url) {
  if (!url || url === storyCoverPlaceholder) return `${root}${storyCoverPlaceholder}`;
  return thumbnailIndex.value[url] ? `${root}${thumbnailIndex.value[url]}` : prtsThumbnailUrl(url);
}
function handleCoverError(event) {
  const image = event.target;
  const original = image.dataset.originalSrc;
  const fallback = new URL(`${root}${storyCoverPlaceholder}`, window.location.href).href;
  if (image.src === fallback) return;
  if (image.dataset.storyCover && !image.dataset.coverFallbackUsed) {
    image.dataset.coverFallbackUsed = 'true';
    const storyCover = new URL(image.dataset.storyCover, window.location.href).href;
    if (image.src !== storyCover) { image.src = storyCover; image.parentElement.classList.remove('operator-portrait'); return; }
  }
  if (original?.startsWith('https://') && image.src !== new URL(original).href) image.src = original;
  else image.src = fallback;
}
function handleSceneImageError(event) {
  const image = event.target;
  const original = image.dataset.originalSrc;
  if (original && image.src !== new URL(original, window.location.href).href) {
    originalImages.add(original);
    image.src = original;
  } else image.style.display = 'none';
}
const base = computed(() => `${root}${selectedStoryId.value}/`);
const frame = ref(null);
const manifest = ref(null);
const error = ref('');
const visibleText = ref('');
const isTyping = ref(false);
const canGoBack = ref(false);
const savedAudioVolume = Number(storedPreference('story-audio-volume', .5));
const initialAudioVolume = Number.isFinite(savedAudioVolume) ? Math.min(1, Math.max(0, savedAudioVolume)) : .5;
const audioVolume = ref(storedPreference('story-audio-enabled', true) === true ? initialAudioVolume : 0);
const audioEnabled = computed(() => audioVolume.value > 0);
let lastAudibleVolume = initialAudioVolume > 0 ? initialAudioVolume : .5;
const sceneVideo = ref(null);
const sceneCamera = ref(null);
const characterIndex = ref({});
const endingDialog = ref(null);
const endingOpen = ref(false);
const endingArmed = ref(false);
let endingGuardTimer;
let endingReturnFocus;
const skipDialog = ref(null);
const skipOpen = ref(false);
const skipTarget = ref('');
const summaryText = ref('');
const summaryStatus = ref('loading');
let summaryRequest = 0;
let skipReturnFocus;
let skipOpenedAt = 0;
let resumeSkipVideo = false;
async function loadCurrentSummary() {
  const request = ++summaryRequest;
  const storyId = selectedStoryId.value;
  const language = locale.value;
  summaryText.value = '';
  summaryStatus.value = 'loading';
  const result = await loadStorySummary({ root, storyId, locale: language });
  if (disposed || request !== summaryRequest || storyId !== selectedStoryId.value || language !== locale.value) return;
  summaryText.value = result.text;
  summaryStatus.value = result.status;
}
async function openSkip(target) {
  if (!frame.value || skipOpen.value) return;
  if (frame.value.type === 'end') { openEnding(); return; }
  closeLog();
  skipReturnFocus = document.activeElement;
  skipTarget.value = target || nextStory.value?.id || '';
  skipOpen.value = true;
  skipOpenedAt = performance.now();
  resumeSkipVideo = !!sceneVideo.value && !sceneVideo.value.paused;
  sceneVideo.value?.pause();
  if (isTyping.value && frame.value.type === 'dialogue') {
    clearTyping();
    visibleText.value = localize(frame.value.text);
    isTyping.value = false;
  }
  loadCurrentSummary();
  await nextTick();
  if (!skipOpen.value) return;
  skipDialog.value?.showModal();
  skipDialog.value?.querySelector('#story-skip-title')?.focus({ preventScroll: true });
}
function resetSkip() { skipOpen.value = false; skipTarget.value = ''; resumeSkipVideo = false; }
function closeSkip(resume = true) {
  const shouldPlay = resume && resumeSkipVideo;
  skipDialog.value?.close();
  resetSkip();
  if (shouldPlay) sceneVideo.value?.play().catch(() => {});
  if (resume) skipReturnFocus?.focus?.({ preventScroll: true });
}
function guardSkipClick(event) {
  if (performance.now() - skipOpenedAt < 700 || event.detail > 1) { event.preventDefault(); event.stopPropagation(); }
}
function guardSkipKey(event) {
  if (['Enter', 'Space'].includes(event.code) && (performance.now() - skipOpenedAt < 700 || event.repeat)) { event.preventDefault(); event.stopPropagation(); }
}
function confirmSkip() {
  const target = skipTarget.value;
  closeSkip(false);
  // Skipping does not mark the unread remainder as completed.
  if (target) selectStoryId(target); else returnToEpisodes();
}
let cameraAnimation;
let cameraRequest = 0;
const portraitVisual = name => resolveStoryPortrait(name, characterIndex.value, prtsVariables);
function stopCameraMotion() { cameraRequest++; cameraAnimation?.cancel(); cameraAnimation = null; }
async function playCameraMotion(currentFrame) {
  stopCameraMotion();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || currentFrame?.type === 'video') return;
  const token = cameraRequest;
  await nextTick();
  for (const event of currentFrame?.events || []) {
    if (event.type !== 'cameraShake' || !sceneCamera.value || token !== cameraRequest) continue;
    if (event.stop) { cameraAnimation?.cancel(); continue; }
    const duration = Math.max(0, Math.min(10, event.duration));
    if (!duration) continue;
    const steps = Math.max(2, Math.min(300, Math.round(duration * Math.max(1, event.vibrato))));
    const keyframes = Array.from({ length: steps + 1 }, (_, index) => {
      const strength = index === 0 || index === steps ? 0 : event.fadeout ? 1 - index / steps : 1;
      const x = Math.sin(index * 2.4) * Math.min(40, Math.abs(event.x)) * strength;
      const y = Math.cos(index * 1.7) * Math.min(40, Math.abs(event.y)) * strength;
      return { transform: `translate(${x}px, ${y}px)` };
    });
    cameraAnimation = sceneCamera.value.animate(keyframes, { duration: duration * 1000 });
    try { await cameraAnimation.finished; } catch { return; }
  }
}
async function openEnding() {
  if (endingOpen.value) return;
  closeLog();
  endingReturnFocus = document.activeElement;
  endingOpen.value = true;
  loadCurrentSummary();
  await nextTick();
  if (endingOpen.value && frame.value?.type === 'end' && !endingDialog.value?.open) {
    endingDialog.value?.showModal();
    endingDialog.value?.querySelector('#story-ending-title')?.focus({ preventScroll: true });
    endingGuardTimer = setTimeout(() => { if (endingOpen.value) endingArmed.value = true; }, 700);
  }
}
function resetEndingGuard() { clearTimeout(endingGuardTimer); endingArmed.value = false; endingOpen.value = false; }
function guardEndingClick(event) {
  if (!endingArmed.value || event.detail > 1) { event.preventDefault(); event.stopPropagation(); }
}
function guardEndingKey(event) {
  if (['Enter', 'Space'].includes(event.code) && (!endingArmed.value || event.repeat)) { event.preventDefault(); event.stopPropagation(); }
}
function closeEnding() { endingDialog.value?.close(); resetEndingGuard(); endingReturnFocus?.focus?.({ preventScroll: true }); }
const logDialog = ref(null);
const logOpen = ref(false);
const storyLog = ref([]);
let loggedFrames = new WeakSet();
let logReturnFocus;
const memorySound = createMemorySound();
let memoryInteractionAt = -Infinity;
function unlockMemorySound() { memoryInteractionAt = performance.now(); if (audioEnabled.value) memorySound.unlock(); }
watch(rackIndex, (index, previous) => {
  if (index !== previous && audioEnabled.value && performance.now() - memoryInteractionAt < 1500) memorySound.play(audioVolume.value);
});
function applyVideoVolume() { if (sceneVideo.value) { sceneVideo.value.volume = audioVolume.value; sceneVideo.value.muted = !audioEnabled.value; } }
function applyAudioSettings(audio) { audio.volume = volumeOf(audio.storyVolume ?? 1) * audioVolume.value; audio.muted = !audioEnabled.value; }
watch([audioVolume, audioEnabled], ([volume, enabled], [, previouslyEnabled]) => {
  if (volume > 0) lastAudibleVolume = volume;
  savePreference('story-audio-volume', audioVolume.value);
  savePreference('story-audio-enabled', enabled);
  if (enabled !== previouslyEnabled) audioProblem.value = '';
  for (const audio of [introAudio, musicAudio, ...soundEffects]) if (audio) applyAudioSettings(audio);
  applyVideoVolume();
  if (enabled && !previouslyEnabled) {
    memorySound.unlock();
    for (const audio of [introAudio, musicAudio, ...soundEffects]) if (audio && audio.paused && !audio.ended && !audio.storyTimer) audio.play().catch(reportAudio);
  }
});
async function openLog() {
  logReturnFocus = document.activeElement;
  logOpen.value = true;
  await nextTick();
  if (!logOpen.value) return;
  if (!logDialog.value?.open) logDialog.value?.showModal();
  logDialog.value?.querySelector('.story-log-entries')?.lastElementChild?.scrollIntoView({ block: 'nearest' });
}
function closeLog() { logDialog.value?.close(); logOpen.value = false; logReturnFocus?.focus?.({ preventScroll: true }); }
function dismissLogBackdrop(event) {
  if (event.target !== logDialog.value) return;
  const box = logDialog.value.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeLog();
}

const audioProblem = ref('');
const videoFailed = ref(false);
const videoAttempt = ref(0);
const commandCount = ref(0);
let runner = null;
let timer = null;
let sourceText = '';
const translationStatus = ref('original');
const localizedTitles = ref({});
const translationNotice = computed(() => {
  const messages = {
    en: { game: 'English game text · Switch language to restart this segment.', missing: 'English text is not available for this segment. Showing the Chinese original.', failed: 'English text could not be loaded. Showing the Chinese original.' },
    ja: { game: '日本語版ゲームテキスト · 言語を切り替えると、このエピソードを最初から再生します。', missing: 'このエピソードの日本語訳は未収録です。中国語の原文を表示しています。', failed: '日本語訳を読み込めませんでした。中国語の原文を表示しています。' },
    ko: { game: '한국어판 게임 텍스트 · 언어를 변경하면 현재 에피소드를 처음부터 재생합니다.', missing: '이 에피소드의 한국어 번역이 아직 없습니다. 중국어 원문을 표시합니다.', failed: '한국어 번역을 불러오지 못했습니다. 중국어 원문을 표시합니다.' },
  };
  return messages[locale.value]?.[translationStatus.value] || '';
});
watch(locale, () => { if (screen.value === 'player') loadStory(); });
let commands = [];
let loadingToken = 0;
let disposed = false;
let musicAudio = null;
let introAudio = null;
let currentMusicKey = '';
const soundEffects = new Set();
const preloaded = new Set();
const preloadingImages = new Map();
const preloadQueue = [];
let preconnectLink = null;

function localize(text) {
  text = localizedTitles.value[locale.value]?.[String(text || '')] || text;
  return normalizeChineseMusicText(String(text || '').replaceAll('{@nickname}', ({ en: 'Doctor', ja: 'ドクター', ko: '박사' }[locale.value] || '博士')), locale.value);
}

function originalAssetPath(id) {
  const portrait = portraitVisual(id);
  if (portrait?.baseUrl) return portrait.baseUrl;
  const raw = String(id || '').split('#')[0];
  const key = raw.startsWith('$') ? prtsVariables[raw.slice(1)] || raw : raw;
  const entry = manifest.value?.assets?.[key];
  return entry?.url || (entry?.path ? `${base.value}${entry.path}` : '');
}

function assetPath(id) {
  const original = originalAssetPath(id);
  const width = /\/Avg_bg_/i.test(original) ? 1280 : 960;
  return originalImages.has(original) ? original : prtsThumbnailUrl(original, width);
}

function backgroundPreview(id) {
  const thumbnail = thumbnailIndex.value[originalAssetPath(id)];
  return thumbnail ? `${root}${thumbnail}` : '';
}

function audioPath(entry) { return entry?.path ? `${base.value}${entry.path}` : entry?.url || ''; }

function videoPath(id) {
  const key = String(id || '').replace(/^\$/, '');
  const entry = manifest.value?.videos?.[key] || manifest.value?.videos?.[prtsVariables[key]];
  return audioPath(entry);
}
const shadeStyle = computed(() => {
  const shade = frame.value?.state?.shade;
  return shade ? { backgroundColor: `rgba(${shade.red}, ${shade.green}, ${shade.blue}, ${shade.alpha})` } : {};
});

function clearTyping() {
  if (timer) window.clearInterval(timer);
  timer = null;
}

function preloadVisual(id, priority = 'low') {
  const url = assetPath(String(id || '').split('#')[0]);
  if (!url || preloaded.has(url)) return false;
  if (priority === 'low' && preloadQueue.length >= 6) return false;
  preloaded.add(url);
  const job = { url, original: originalAssetPath(id), priority };
  if (priority === 'high') preloadQueue.unshift(job);
  else preloadQueue.push(job);
  drainPreloadQueue();
  return true;
}

function clearImagePreloads() {
  for (const job of preloadQueue) preloaded.delete(job.url);
  preloadQueue.length = 0;
  for (const [url, image] of preloadingImages) {
    image.onload = null;
    image.onerror = null;
    image.removeAttribute('src');
    preloaded.delete(url);
  }
  preloadingImages.clear();
}

function drainPreloadQueue() {
  if (disposed || screen.value !== 'player') return;
  while (preloadingImages.size < 3 && preloadQueue.length) {
    const { url, original, priority } = preloadQueue.shift();
    const image = new window.Image();
    image.decoding = 'async';
    image.fetchPriority = priority;
    preloadingImages.set(url, image);
    const finish = () => { preloadingImages.delete(url); drainPreloadQueue(); };
    image.onload = finish;
    image.onerror = () => {
      preloaded.delete(url);
      if (url !== original) {
        originalImages.add(original);
        if (!preloaded.has(original)) { preloaded.add(original); preloadQueue.unshift({ url: original, original, priority }); }
      }
      finish();
    };
    image.src = url;
  }
}

function preloadUpcoming() {
  if (!frame.value || screen.value !== 'player') return;
  for (const id of [frame.value.state.background, frame.value.state.image, ...frame.value.state.portraits.map(p => p.name)].filter(Boolean)) preloadVisual(id, 'high');
  const line = frame.value?.command?.line || 0;
  let count = 0;
  let scanned = 0;
  for (const command of commands) {
    if (command.line <= line) continue;
    if (++scanned > 120) return;
    const a = command.attributes;
    const ids = ['background', 'image', 'imagetween'].includes(command.kind)
      ? [a.image] : ['character', 'charslot'].includes(command.kind) ? [a.name, a.name2, a.name3] : [];
    for (const id of ids.filter(Boolean)) {
      if (preloadVisual(id)) count += 1;
      if (count >= 3) return;
    }
  }
}

function audioEntry(key) {
  const entries = manifest.value?.audio || {};
  return entries[key] || entries[Object.keys(entries).find(name => name.toLowerCase() === String(key).toLowerCase())];
}
const volumeOf = value => Number.isFinite(Number(value)) ? Math.min(1, Math.max(0, Number(value))) : 1;
function reportAudio(error) { audioProblem.value = error?.name === 'NotAllowedError' ? 'blocked' : 'failed'; }
function stopMusic() {
  for (const audio of [introAudio, musicAudio]) if (audio) { audio.onended = null; audio.onerror = null; audio.pause(); audio.removeAttribute('src'); audio.load(); }
  introAudio = musicAudio = null;
  currentMusicKey = '';
}
function stopEffects(channel) {
  for (const effect of soundEffects) {
    if (channel && effect.storyChannel !== channel) continue;
    clearTimeout(effect.storyTimer);
    effect.onended = effect.onerror = null;
    effect.pause(); effect.removeAttribute('src'); effect.load();
    soundEffects.delete(effect);
  }
}
function syncMusic() {
  const music = frame.value?.state?.music;
  const playable = !['video', 'end'].includes(frame.value?.type);
  const key = playable && music?.key ? music.key + ':' + music.instance : '';
  const volume = volumeOf(music?.volume);
  if (key === currentMusicKey) {
    for (const audio of [introAudio, musicAudio]) if (audio) { audio.storyVolume = volume; applyAudioSettings(audio); }
    return;
  }
  stopMusic();
  if (!key) return;
  const loopEntry = audioEntry(music.key);
  if (!loopEntry) { audioProblem.value = 'missing'; return; }
  currentMusicKey = key;
  const playLoop = () => {
    if (currentMusicKey !== key || musicAudio) return;
    if (introAudio) { introAudio.onended = introAudio.onerror = null; introAudio.pause(); introAudio.removeAttribute('src'); introAudio.load(); introAudio = null; }
    const audio = musicAudio = new Audio(audioPath(loopEntry));
    audio.loop = true; audio.storyVolume = volumeOf(frame.value?.state?.music?.volume); applyAudioSettings(audio);
    audio.onerror = () => { if (musicAudio === audio) reportAudio(); };
    audio.play().catch(error => { if (musicAudio === audio) reportAudio(error); });
  };
  const introEntry = audioEntry(music.intro);
  if (introEntry && music.intro !== music.key) {
    const audio = introAudio = new Audio(audioPath(introEntry));
    audio.storyVolume = volume; applyAudioSettings(audio); audio.onended = playLoop; audio.onerror = playLoop;
    audio.play().catch(error => { if (introAudio !== audio || currentMusicKey !== key) return; if (error.name === 'NotAllowedError') reportAudio(error); else playLoop(); });
  } else playLoop();
}
function startEffect(event) {
  const entry = audioEntry(event.key);
  if (!entry) { audioProblem.value = 'missing'; return; }
  stopEffects(event.channel);
  const effect = new Audio(audioPath(entry));
  effect.storyChannel = event.channel; effect.storyInstance = event.instance;
  effect.loop = event.loop; effect.storyVolume = volumeOf(event.volume); applyAudioSettings(effect);
  soundEffects.add(effect);
  effect.onended = () => soundEffects.delete(effect);
  effect.onerror = () => { if (soundEffects.has(effect)) { soundEffects.delete(effect); reportAudio(); } };
  const play = () => effect.play().catch(error => { if (soundEffects.has(effect)) { soundEffects.delete(effect); reportAudio(error); } });
  if (event.delay) effect.storyTimer = setTimeout(() => { effect.storyTimer = null; play(); }, event.delay * 1000); else play();
}
function playFrameSounds(replayEvents = true) {
  if (!frame.value || ['video', 'end'].includes(frame.value.type)) { stopEffects(); return; }
  if (replayEvents) for (const event of frame.value.events || []) {
    if (event.type === 'stopSound') stopEffects(event.channel);
    else if (event.type === 'soundVolume') {
      for (const effect of soundEffects) if (!event.channel || effect.storyChannel === event.channel) { effect.storyVolume = volumeOf(event.volume); applyAudioSettings(effect); }
    } else if (event.type === 'sound') startEffect(event);
  }
  const loops = frame.value.state.sounds || {};
  for (const effect of [...soundEffects]) if (effect.loop && loops[effect.storyChannel]?.instance !== effect.storyInstance) stopEffects(effect.storyChannel);
  for (const event of Object.values(loops)) {
    const existing = [...soundEffects].find(effect => effect.loop && effect.storyChannel === event.channel && effect.storyInstance === event.instance);
    if (existing) { existing.storyVolume = volumeOf(event.volume); applyAudioSettings(existing); } else startEffect(event);
  }
}
function retryAudio() {
  audioProblem.value = '';
  stopMusic(); stopEffects();
  syncMusic(); playFrameSounds(false);
}
function toggleAudio() {
  if (audioVolume.value > 0) lastAudibleVolume = audioVolume.value;
  audioVolume.value = audioEnabled.value ? 0 : lastAudibleVolume;
}

let suppressSound = false;
watch([frame, locale], ([nextFrame], [previousFrame]) => {
  if (nextFrame !== previousFrame) {
    if (suppressSound) stopCameraMotion(); else playCameraMotion(nextFrame);
    if (screen.value === 'player' && nextFrame?.type === 'end') openEnding(); else closeEnding();
  }
  if (nextFrame?.type === 'dialogue' && !loggedFrames.has(nextFrame)) {
    loggedFrames.add(nextFrame);
    storyLog.value.push({ kind: 'dialogue', speaker: nextFrame.speaker, text: nextFrame.text, line: nextFrame.command?.line });
  }
  if (screen.value === 'player' && nextFrame?.type === 'end' && selectedStoryId.value) {
    markCompleted(selectedStoryId.value);
  }
  clearTyping();
  preloadUpcoming();
  syncMusic();
  if (nextFrame !== previousFrame) {
    videoFailed.value = false;
    if (suppressSound) stopEffects();
    playFrameSounds(!suppressSound);
  }
  suppressSound = false;
  if (frame.value?.type !== 'dialogue') {
    visibleText.value = '';
    isTyping.value = false;
    return;
  }
  const chars = Array.from(localize(frame.value.text));
  let count = 0;
  visibleText.value = '';
  isTyping.value = true;
  timer = window.setInterval(() => {
    count = Math.min(chars.length, count + 2);
    visibleText.value = chars.slice(0, count).join('');
    if (count === chars.length) {
      isTyping.value = false;
      clearTyping();
    }
  }, 25);
}, { flush: 'sync' });

function advance() {
  if (!runner || skipOpen.value || frame.value?.type !== 'dialogue') return;
  if (isTyping.value) {
    clearTyping();
    visibleText.value = localize(frame.value.text);
    isTyping.value = false;
    return;
  }
  frame.value = runner.next();
  canGoBack.value = runner.canPrevious();
}

function choose(value) {
  if (!runner) return;
  const choice = frame.value?.options?.find(option => option.value === value);
  if (choice) storyLog.value.push({ kind: 'choice', text: choice.label, line: frame.value.command?.line });
  frame.value = runner.choose(value);
  canGoBack.value = runner.canPrevious();
}

function goBack() {
  if (!runner) return;
  suppressSound = true;
  frame.value = runner.previous();
  canGoBack.value = runner.canPrevious();
}

function advanceVideo() {
  if (!runner || skipOpen.value || frame.value?.type !== 'video') return;
  frame.value = runner.next();
  canGoBack.value = runner.canPrevious();
}

function restart() {
  if (!manifest.value || !sourceText) return;
  stopMusic(); stopEffects(); audioProblem.value = '';
  closeLog(); storyLog.value = []; loggedFrames = new WeakSet();
  runner = createStoryRunner(commands);
  frame.value = runner.next();
  canGoBack.value = false;
}

function handleKeydown(event) {
  if (screen.value !== 'player' || logOpen.value || endingOpen.value || skipOpen.value) return;
  if (event.target instanceof HTMLElement && ['BUTTON', 'INPUT', 'TEXTAREA', 'SELECT', 'VIDEO'].includes(event.target.tagName)) return;
  if (event.code === 'Space' || event.code === 'Enter') { event.preventDefault(); advance(); }
  if (event.code === 'ArrowLeft') goBack();
}

async function loadStory() {
  const token = ++loadingToken;
  closeSkip(false);
  summaryRequest++;
  summaryText.value = '';
  summaryStatus.value = 'loading';
  closeEnding(); stopCameraMotion();
  closeLog();
  storyLog.value = [];
  loggedFrames = new WeakSet();
  clearImagePreloads();
  stopMusic();
  clearTyping();
  stopEffects();
  audioProblem.value = '';
  manifest.value = null;
  frame.value = null;
  error.value = '';
  translationStatus.value = 'original';
  sourceText = '';
  commands = [];
  runner = null;
  try {
    if (selectedStory.value?.available === false) throw new Error(labels.value.unavailable);
    const [manifestResponse, scriptResponse] = await Promise.all([fetch(`${base.value}manifest.json`), fetch(`${base.value}script.txt`)]);
    if (!manifestResponse.ok || !scriptResponse.ok) throw new Error(labels.value.unavailable);
    const [nextManifest, nextSource] = await Promise.all([manifestResponse.json(), scriptResponse.text()]);
    if (token !== loadingToken) return;
    manifest.value = nextManifest;
    preloadVisual(nextManifest.firstVisual, 'high');
    const localized = await loadLocalizedStory({ root, storyId: selectedStoryId.value, locale: locale.value, source: nextSource });
    if (token !== loadingToken) return;
    translationStatus.value = localized.status;
    sourceText = localized.source;
    if (token !== loadingToken) return;
    commands = parseStoryScript(sourceText);
    commandCount.value = commands.length;
    restart();
  } catch (cause) {
    if (token === loadingToken) error.value = cause.message || String(cause);
  }
}

function selectStoryId(id) {
  if (screen.value === 'player' && selectedStoryId.value === id) return;
  stopReelReaderTransition({ reset: true });
  selectedStoryId.value = id;
  lastOpenedId.value = id;
  savePreference('story-library-last-opened', id);
  screen.value = 'player';
  loadStory();
  focusScreenHeading();
}

function openCollection(collection) {
  if (!collection) return;
  stopReelReaderTransition({ reset: true });
  activeCollection.value = collection;
  if (viewMode.value === 'sequence') {
    const index = readingRackEntries.value.findIndex(node => !node.branchLink && node.group === collection.group);
    if (index >= 0) readingOffset.value = index;
  }
  selectedGroup.value = collection.key;
  episodeSearch.value = '';
  selectedPhase.value = '';
  reelOffset.value = 0;
  screen.value = 'episodes';
  focusScreenHeading();
}

function clearPlayback() {
  loadingToken += 1;
  closeSkip(false);
  summaryRequest++;
  summaryText.value = '';
  summaryStatus.value = 'loading';
  clearImagePreloads();
  clearTyping();
  stopMusic();
  stopEffects();
  audioProblem.value = '';
  runner = null;
  frame.value = null;
  manifest.value = null;
  sourceText = '';
  translationStatus.value = 'original';
  commands = [];
  error.value = '';
  canGoBack.value = false;
}

function returnToEpisodes() {
  stopReelReaderTransition({ reset: true });
  clearPlayback();
  screen.value = activeCollection.value ? 'episodes' : 'collections';
  focusScreenHeading();
}

function returnToCollections() {
  stopReelReaderTransition({ reset: true });
  screen.value = 'collections';
  focusScreenHeading();
}

const screenHeading = ref(null);
async function focusScreenHeading() {
  await nextTick();
  screenHeading.value?.focus({ preventScroll: true });
  screenHeading.value?.scrollIntoView({ block: 'start', behavior: 'instant' });
}

onMounted(async () => {
  document.addEventListener('pointerdown', dismissArchiveTools);
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('blur', cancelRackDrag);
  if (!document.head.querySelector('link[rel="preconnect"][href="https://media.prts.wiki"]')) {
    preconnectLink = document.createElement('link');
    preconnectLink.rel = 'preconnect';
    preconnectLink.href = 'https://media.prts.wiki';
    document.head.append(preconnectLink);
  }
  try {
    const [response, variables, thumbnails, metadata, titles, characters] = await Promise.all([
      fetch(`${root}catalog.json`),
      fetch(`${root}prts-variables.json`).then(response => response.ok ? response.json() : {}).catch(() => ({})),
      fetch(`${root}thumbnail-index.json`).then(response => response.ok ? response.json() : {}).catch(() => ({})),
      fetch(`${root}archive-metadata.json`).then(response => response.ok ? response.json() : {}).catch(() => ({})),
      fetch(`${root}localizations/titles.json`).then(response => response.ok ? response.json() : {}).catch(() => ({})),
      fetch(`${root}character-index.json`).then(response => response.ok ? response.json() : {}).catch(() => ({})),
    ]);
    if (!response.ok) throw new Error('Story catalog unavailable');
    const nextCatalog = await response.json();
    if (disposed) return;
    prtsVariables = variables;
    thumbnailIndex.value = thumbnails;
    archiveMetadata.value = metadata;
    localizedTitles.value = titles;
    characterIndex.value = characters;
    catalog.value = fillStoryCoverFallbacks(nextCatalog.map(story => archiveStory(classifyStory(story), metadata)));
    if (!catalog.value.length) throw new Error('Story catalog is empty');
  } catch (cause) { if (!disposed) catalogError.value = cause.message || String(cause); }
});
onUnmounted(() => {
  document.removeEventListener('pointerdown', dismissArchiveTools);
  closeSkip(false);
  summaryRequest++;
  cancelRackDrag();
  stopReelReaderTransition({ reset: true });
  rackObserver?.disconnect();
  clearTimeout(rackClickTimer);
  memorySound.close();
  stopCameraMotion(); closeEnding();
  closeLog();
  disposed = true;
  loadingToken += 1;
  clearTyping();
  stopMusic();
  stopEffects();
  audioProblem.value = '';
  clearImagePreloads();
  preconnectLink?.remove();
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('blur', cancelRackDrag);
});
</script>

<style scoped>
.story-line-layout.with-line-rail {
  position: relative;
  --story-line-rail-width: clamp(96px, 20%, 210px);
  display: grid;
  grid-template-columns: clamp(96px, 20%, 210px) minmax(0, 1fr);
  gap: 12px;
}
.story-line-rail {
  max-height: min(430px, 58vh);
  overflow-y: auto;
  align-self: start;
  border-inline-start: 1px solid #716951;
}
.story-line-rail button, .rack-junction button {
  display: grid;
  gap: 4px;
  min-height: 44px;
  padding: 10px;
  border: 1px solid transparent;
  background: #131c26;
  color: #e1eaf0;
  text-align: start;
  font: inherit;
  cursor: pointer;
}
.story-line-rail button { width: 100%; overflow-wrap: anywhere; }
.story-line-rail button[aria-pressed="true"], .rack-junction button { border-color: #9a865e; color: #f4dfb6; }
.story-line-rail small { font-size: .65rem; }
.rack-junction {
  position: absolute;
  top: 35px;
  left: 50%;
  display: grid;
  gap: 4px;
  transform: translateX(calc(-50% + var(--rack-x)));
}
.rack-junction::after, .archive-console .rack-card.rack-bridge::after {
  content: '';
  display: block;
  width: 1px;
  height: 22px;
  margin-inline: auto;
  background: #d8bc82;
  pointer-events: none;
}
.rack-junction button { min-height: 36px; padding: 5px 8px; font-size: .7rem; }
.rack-junction button:disabled { opacity: .55; cursor: default; }
.archive-console .rack-card.rack-bridge {
  top: 44%;
  width: clamp(116px, 36%, 210px);
  border-color: #9a865e;
}
.archive-console .rack-card.rack-bridge .rack-art { height: 90px; }
.story-heading{position:relative;top:auto;z-index:auto;box-sizing:border-box;width:auto;padding:0;margin-bottom:16px;text-align:left;background:transparent;backdrop-filter:none;box-shadow:none;display:flex;flex-direction:row;justify-content:space-between;align-items:end;gap:16px}
.story-heading h1{font-size:clamp(1.6rem,4vw,2.5rem);margin:2px 0 4px;scroll-margin-top:100px}
.story-heading p{margin:0;color:#abb8c6}.story-heading .eyebrow{color:#62b9d3;letter-spacing:.25em;font-size:.72rem}
.story-heading a{color:#9bd9ee;text-decoration:none;white-space:nowrap}
.heading-actions{display:flex;align-items:center;justify-content:end;gap:14px;flex-wrap:wrap}.heading-actions button{border:1px solid #645b4d;background:#211e19;color:#dcc5a0;padding:9px 12px;border-radius:4px;cursor:pointer;font:inherit;font-size:.78rem}.heading-actions button:hover{background:#373022}.heading-actions button:focus-visible{outline:2px solid #e6c896;outline-offset:3px}.story-heading h1:focus{outline:none}
.story-library{margin-bottom:24px;background:radial-gradient(ellipse at 100% 0,#363a3e44,transparent 60%),linear-gradient(135deg,#161819,#070809);border:1px solid #44484a;border-radius:2px;padding:24px 0 12px;box-shadow:0 16px 48px #0004}
.library-heading,.library-filters{display:flex;align-items:center;gap:12px;padding:0 20px}
.library-heading{justify-content:space-between;margin-bottom:16px}.library-heading .eyebrow{color:#c2a677;font:10px monospace;letter-spacing:.2em}.library-heading p{margin:5px 0 0;font-weight:600;font-size:1.1rem}.library-heading p span{color:#c2a677;margin-left:8px;font:12px monospace}
.archive-hint{color:#9eaaaF;font-size:.75rem}.archive-breadcrumb{padding:0 20px;margin:0 0 12px;color:#c2a677;font-size:.76rem;line-height:1.6}
.library-filters{margin-bottom:16px;flex-wrap:wrap}.library-filters input{flex:1;min-width:180px}.library-filters select{max-width:240px}
.library-filters input,.library-filters select{box-sizing:border-box;border:1px solid #435058;border-radius:3px;background:#0b141b;color:#e6e7e9;padding:9px 12px;font:inherit;font-size:.8rem;min-width:0}
.library-filters input::placeholder{color:#8c969d}.library-filters input:focus-visible,.library-filters select:focus-visible{outline:2px solid #c2a677;outline-offset:2px}
.stage-wrap::before,.stage-wrap::after{content:'';position:absolute;left:0;right:0;height:12px;background:repeating-linear-gradient(90deg,transparent 0 10px,#a7a69e 10px 25px,transparent 25px 38px);opacity:.6;pointer-events:none}.collection-open{display:block;margin-top:10px;color:#c2a677;font-size:.72rem}.library-empty{padding:24px 20px;color:#aeb5bc}
.story-message{padding:40px;background:#101922;border:1px solid #344753;border-radius:8px}
.story-shell{background:#0a1017;border:1px solid #45606b;box-shadow:0 24px 60px #0008;border-radius:10px;overflow:hidden}
.stage-wrap{position:relative;padding-block:26px;background:#07090c;border-block:1px solid #655846}
.stage-wrap::before{top:7px;z-index:4}.stage-wrap::after{bottom:7px;z-index:4}
.story-stage{position:relative;aspect-ratio:16/9;overflow:hidden;cursor:pointer;background:#06090e}
.story-stage.grayscale .scene-backdrop,.story-stage.grayscale .scene-image,.story-stage.grayscale .portrait-row{filter:grayscale(1)}
.scene-backdrop,.scene-image,.scene-vignette,.scene-shade{position:absolute;inset:0;width:100%;height:100%}
.scene-backdrop,.scene-image{object-fit:contain}
.scene-preview{filter:blur(2px)}
.scene-vignette{background:linear-gradient(180deg,#02070b88 0%,transparent 28%,transparent 52%,#010407bb 100%)}
.scene-video{position:absolute;z-index:3;inset:0;width:100%;height:100%;object-fit:contain;background:#000}
.portrait-row{position:absolute;inset:4% 2% 12%;display:flex;align-items:end;justify-content:center;pointer-events:none}
.portrait{width:min(40%,440px);height:100%;object-fit:contain;object-position:bottom;filter:drop-shadow(0 14px 18px #0008);transition:filter .25s,opacity .25s}
.portrait:not(:first-child){margin-left:-6%}.portrait.subdued{filter:brightness(.38) saturate(.45);opacity:.78}
.scene-shade{pointer-events:none;transition:background-color .25s}
.story-dialogue-panel{position:absolute;inset:26px 0;pointer-events:none}
.video-mode .story-dialogue-panel{position:relative;inset:auto;min-height:0}
.video-mode .end-box{position:relative;inset:auto;margin:12px 5% 0}
.dialogue-box,.decision-box,.end-box{position:absolute;z-index:2;left:5%;right:5%;bottom:4%;background:#08121bdc;border-top:2px solid #7ccde5;box-shadow:0 10px 30px #000a;backdrop-filter:blur(7px)}
.dialogue-box,.decision-box,.end-box{pointer-events:auto}
.dialogue-box{min-height:132px;padding:22px 30px 24px;cursor:pointer}.speaker{display:inline-block;color:#9eddf0;font-weight:700;letter-spacing:.08em}
.dialogue-box p{font-size:clamp(1rem,1.6vw,1.35rem);line-height:1.55;margin:12px 0 0;white-space:pre-wrap}.cursor{color:#69d4f3}
.continue-hint{position:absolute;right:22px;bottom:10px;color:#91b9c5;font-size:.74rem}
.decision-box,.end-box{padding:18px 22px;display:grid;gap:9px;cursor:default}.decision-box p,.end-box p{margin:0;color:#bcd0d9}
.end-box a{color:#dcc5a0}
.decision-box button,.end-box button{border:1px solid #6ea5b6;background:#173746aa;color:#fff;text-align:left;padding:11px 14px;cursor:pointer}
.decision-box button:hover,.decision-box button:focus-visible,.end-box button:hover{background:#2c6071}
.end-box h2{margin:0}.story-controls{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 18px;background:#101d27;color:#adc7d2;font:13px monospace}
.story-controls button{border:1px solid #537784;background:#152b37;color:#e2f5fa;padding:8px 14px;cursor:pointer}.story-controls button:disabled{opacity:.4;cursor:default}
.story-note{margin:12px 16px 16px;color:#829ca8;font-size:.78rem}
@media(max-width:700px){
  .story-page{width:calc(100% - 16px);margin:10px auto 32px}
  .story-heading{align-items:start}.story-heading h1{font-size:1.4rem}
  .story-library{padding-top:14px}.library-heading,.library-filters,.archive-breadcrumb{padding-inline:12px}.library-heading{gap:8px}.library-heading p{font-size:1rem}.archive-hint{display:none}.library-filters{gap:8px}.library-filters input{flex-basis:100%}.library-filters select{flex:1;max-width:none;width:calc(50% - 4px)}
  .story-stage{aspect-ratio:16/9;min-height:0}
  .portrait-row{inset:0 1% 0}.portrait{width:35%}.portrait:not(:first-child){margin-left:-2%}
  .story-dialogue-panel{position:relative;inset:auto;min-height:160px;pointer-events:auto}
  .dialogue-box,.decision-box,.end-box{position:relative;left:auto;right:auto;bottom:auto;min-height:160px;box-shadow:none;backdrop-filter:none;background:#0b1a25}
  .dialogue-box{padding:15px 16px 28px}.dialogue-box p{font-size:1rem;margin-top:8px}.continue-hint{right:12px}
  .story-controls{display:grid;grid-template-columns:1fr 1fr;grid-template-areas:'previous next' 'progress audio';gap:8px;padding:10px}
  .story-controls button{padding:8px}.story-controls button:first-child{grid-area:previous}
  .story-controls span{grid-area:progress;align-self:center}.story-controls button:nth-of-type(2){grid-area:audio}
  .story-controls button:last-child{grid-area:next}
}
@media(prefers-reduced-motion:reduce){.portrait,.scene-shade,.scene-backdrop{transition:none}}
.archive-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:0 20px 18px;color:#aeb7bc;font-size:.75rem}
.view-switch{display:flex;padding:3px;background:#26292c;border:1px solid #53585c;border-radius:20px;gap:3px}
.view-switch button{border:0;border-radius:16px;padding:8px 15px;background:transparent;color:#aeb7bc;font:inherit;cursor:pointer}
.view-switch button.active{background:#e1e3e3;color:#131719}
.archive-toolbar select{border:1px solid #4e565c;padding:8px 12px;background:#131719;color:#dce2e5;font:inherit}
.archive-toolbar button:focus-visible,.reading-route button:focus-visible,.episode-navigation button:focus-visible{outline:2px solid #74d4ee;outline-offset:3px}.reading-status{display:block;color:#87959d;font-size:.7rem;margin-top:9px}.reading-status.read{color:#80d5eb}
.reading-route{padding:0 20px 18px}.reading-route p{margin:0 0 12px;color:#c6d0d4;font-size:.75rem;line-height:1.8}.reading-route p span{color:#798c97}.reading-route nav{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.reading-route button{border:1px solid #48545b;background:#1a2024;color:#c6d0d4;padding:7px 10px;font:inherit;font-size:.7rem;cursor:pointer}.reading-route button:disabled{opacity:.4;cursor:default}.reading-route button small{display:block;font-size:.6rem;margin-top:3px;color:#b9a887}.route-arrow{color:#65747d}
.progress-note{margin:16px 20px 4px;color:#7f919b;font-size:.7rem;line-height:1.6}
.episode-navigation{display:flex;justify-content:space-between;align-items:center;padding:12px 18px;gap:12px;border-top:1px solid #354852;font-size:.75rem;color:#a9c5cf}.episode-navigation span{text-align:center}.episode-navigation button{background:#16262e;color:#cce5ee;border:1px solid #537784;padding:8px 12px;font:inherit;cursor:pointer}.episode-navigation button:disabled{opacity:.35;cursor:default}
@media(max-width:700px){.archive-toolbar{padding-inline:12px}.view-switch button{padding:8px 10px}.reading-route{padding-inline:12px}.progress-note{margin-inline:12px}.episode-navigation{gap:6px;padding:10px 8px}.episode-navigation button{padding:7px;font-size:.65rem}.episode-navigation span{font-size:.65rem}}
/* Banner archive: fewer controls, generous artwork and one clear action. */
.story-library{padding-top:26px;border-color:#34434b;background:radial-gradient(ellipse at 90% 0,#173a4640,transparent 45%),#0b1014;border-radius:8px;overflow:hidden}
.library-heading{margin-bottom:24px}.library-heading .eyebrow{color:#738b98}.library-heading p{font-size:1.05rem;font-weight:500}.archive-hint{display:none}
.library-filters{gap:10px;margin-bottom:12px}.library-filters select{max-width:210px;flex:0 1 210px}.library-filters input{background:#131d23;border-color:#34444d}.library-filters input,.library-filters select{border-radius:6px;padding-block:12px}
.archive-toolbar{padding-bottom:20px}.view-switch{border:0;border-radius:6px;background:#18232b;padding:4px;gap:4px}.view-switch button{border-radius:4px;padding:8px 16px;transition:background .25s,color .25s}.view-switch button.active{background:#365664;color:#e4f8ff}.view-switch button:hover{color:#e4f8ff}
.filter-toggle{display:flex;gap:22px;align-items:center;background:transparent;border:0;color:#92a9b5;font:inherit;padding:8px;cursor:pointer}.filter-toggle:hover{color:#bdefff}.advanced-filters{padding-bottom:10px}.archive-breadcrumb{color:#778e9b;font-size:.7rem;margin-bottom:18px}.view-banner .collection-open,.view-banner .reading-status{color:#a6b9c4;margin-top:12px;font-size:.75rem}
.reading-route p{font-size:.68rem;color:#7f99a8}.reading-route details{border-block:1px solid #2d404c;padding:12px 0}.reading-route summary{color:#abc5d3;font-size:.75rem;cursor:pointer}.reading-route details[open] nav{margin-top:14px;animation:archive-rise .3s ease}.progress-note{font-size:.65rem;color:#6e8593}
.archive-screen-enter-active{transition:opacity .3s ease,transform .4s cubic-bezier(.2,.7,.3,1)}.archive-screen-leave-active{transition:opacity .15s ease,transform .15s ease}.archive-screen-enter-from{opacity:0;transform:translateY(14px)}.archive-screen-leave-to{opacity:0;transform:translateY(-6px)}
.filter-reveal-enter-active,.filter-reveal-leave-active{transition:opacity .2s,transform .25s}.filter-reveal-enter-from,.filter-reveal-leave-to{opacity:0;transform:translateY(-8px)}
@keyframes archive-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media(max-width:700px){.library-filters select{flex:1 1 40%;max-width:none;width:auto}.library-filters input{flex:1 1 100%}.archive-toolbar{gap:8px}.view-switch button{padding:7px 12px}.filter-toggle{gap:10px;font-size:.7rem}.view-banner .collection-open,.view-banner .reading-status{font-size:.66rem}}
@media(prefers-reduced-motion:reduce){.story-library *,.archive-screen{animation:none!important;transition:none!important;scroll-behavior:auto!important}.archive-screen-enter-from,.archive-screen-leave-to{transform:none}.archive-screen-enter-active,.archive-screen-leave-active{transition:none}}
.story-rack-shell{border-block:1px solid #344b58;background:#071017;position:relative;overflow:hidden}
.story-library .library-heading{display:none}.reading-route nav{flex-wrap:nowrap;overflow-x:auto;padding-bottom:6px}.reading-route nav button{flex:none}.reading-route nav .route-arrow{flex:none}
.story-rack{position:relative;height:440px;max-height:56vh;min-height:355px;overflow:hidden;perspective:1200px;touch-action:pan-y;cursor:grab;user-select:none;isolation:isolate;outline:none}
.story-rack:focus-visible{box-shadow:inset 0 0 0 2px #85d6ee}.story-rack.dragging{cursor:grabbing}
.rack-ambient{position:absolute;inset:-10%;width:120%;height:120%;object-fit:cover;opacity:.25;filter:blur(28px) saturate(.65);pointer-events:none;z-index:-2}.story-rack::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#071017a8,transparent 20% 80%,#071017a8),linear-gradient(0deg,#071017,transparent 30%);pointer-events:none;z-index:15}
.rack-horizon{position:absolute;inset:auto -20% 14%;height:80px;background:radial-gradient(ellipse,#71b4cc26,transparent 65%);border-top:1px solid #96d6e825;transform:rotateX(60deg);pointer-events:none}
.rack-line-label{position:absolute;top:16px;left:24px;color:#9dbcc9;font-size:.75rem;letter-spacing:.12em;z-index:16;pointer-events:none}
.rack-card{position:absolute;left:50%;top:54%;width:min(420px,calc(100% - 64px));padding:0;border:1px solid #425e70;border-radius:6px;background:#10222d;color:#e6f5fb;text-align:left;overflow:hidden;transform:translateX(calc(-50% + var(--rack-x))) translateY(-50%) translateZ(var(--rack-depth)) rotateY(var(--rack-turn)) scale(var(--rack-scale));filter:brightness(var(--rack-brightness));box-shadow:0 22px 30px #0008;transition:transform .48s cubic-bezier(.2,.75,.25,1),filter .35s,border-color .3s,box-shadow .3s;cursor:pointer;transform-style:preserve-3d}
.rack-card.active{border-color:#94dff4;box-shadow:0 24px 38px #0009,0 0 24px #8bdcf21c}.rack-card:focus-visible{outline:2px solid #b5f1ff;outline-offset:-4px}.story-rack.dragging .rack-card{transition:filter .2s,border-color .2s;cursor:grabbing}
.rack-art{position:relative;display:block;height:clamp(130px,calc(56vh - 220px),215px);background:radial-gradient(ellipse at 50% 70%,#425c68,#0c1c27);overflow:hidden}.rack-art img{width:100%;height:100%;object-fit:cover;pointer-events:none;-webkit-user-drag:none;transition:transform .5s}.rack-card.active:hover .rack-art img{transform:scale(1.035)}.rack-art.operator-portrait img{object-fit:contain;padding:10px;box-sizing:border-box}.rack-art::after{content:'';position:absolute;inset:0;background:linear-gradient(transparent 60%,#10222d)}
.rack-number{position:absolute;top:14px;left:18px;font:11px monospace;letter-spacing:.12em;color:#e6f5fb;text-shadow:0 2px 5px #000}
.rack-caption{display:block;padding:14px 22px 18px}.rack-caption>small{display:block;color:#87b9cb;font-size:.65rem;letter-spacing:.07em;margin-bottom:7px}.rack-caption>strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:1.35rem;font-weight:500;line-height:1.4;min-height:1.4em}.rack-caption .collection-open,.rack-caption .reading-status{margin-top:8px;font-size:.7rem;color:#a0b8c5}.rack-caption .reading-status.read{color:#82d9ef}.rack-open{display:flex;align-items:center;justify-content:space-between;border-top:1px solid #45647355;padding-top:11px;margin-top:12px;color:#c2e8f5;font-size:.75rem;opacity:0;transform:translateY(4px);transition:opacity .3s,transform .3s}.rack-card.active .rack-open{opacity:1;transform:translateY(0)}.rack-open>span{transition:transform .25s}.rack-card.active:hover .rack-open>span{transform:translateX(5px)}
.rack-navigation{position:relative;z-index:20;display:flex;gap:24px;align-items:center;justify-content:center;padding:12px 18px 8px;background:#071017}.rack-navigation button{border:1px solid #3c6378;background:#152d3a;color:#c9effc;border-radius:50%;width:40px;height:40px;font-size:18px;cursor:pointer;transition:background .2s,transform .2s}.rack-navigation button:hover:not(:disabled){background:#2c5264;transform:scale(1.07)}.rack-navigation button:disabled{opacity:.3;cursor:default}.rack-navigation button:focus-visible{outline:2px solid #a8e7f8;outline-offset:3px}.rack-navigation>span{font:14px monospace;min-width:90px;text-align:center;color:#d2eff8}.rack-navigation small{color:#6f94a8;font:11px monospace}
.rack-scrubber{display:flex;flex-direction:column;align-items:center;gap:10px;padding:6px 20px 18px;color:#799aa9;font-size:.66rem}.rack-scrubber input{width:min(420px,80%);height:4px;accent-color:#8bd6ec;cursor:pointer}
.ambient-fade-enter-active,.ambient-fade-leave-active{transition:opacity .3s}.ambient-fade-enter-from,.ambient-fade-leave-to{opacity:0}

.view-sequence .rack-horizon{border-color:#87d3e9aa}.view-sequence .rack-number{background:#0a202c;border:1px solid #88d5ed;border-radius:50%;width:32px;height:32px;display:grid;place-items:center;letter-spacing:0;top:12px;left:14px}.view-sequence .rack-card.active .rack-number{background:#85daef;color:#071723}
.reading-route{padding-bottom:10px}.reading-route p{margin-bottom:8px}.archive-breadcrumb{margin-bottom:10px}.library-heading{margin-bottom:16px}.archive-toolbar{padding-bottom:12px}
@media(max-width:700px){.story-rack{height:380px;min-height:335px;max-height:none}.rack-card{width:min(340px,calc(100% - 56px));top:54%}.rack-art{height:170px}.rack-caption{padding:12px 16px 15px}.rack-caption>strong{font-size:1.1rem}.rack-line-label{left:16px;top:12px;font-size:.66rem}.rack-open{padding-top:10px;margin-top:9px;font-size:.7rem}.rack-navigation{gap:18px;padding-top:4px}.rack-scrubber{font-size:.6rem}}
@media(prefers-reduced-motion:reduce){.rack-card,.rack-art img,.rack-navigation button,.rack-open,.rack-open>span,.ambient-fade-enter-active,.ambient-fade-leave-active{transition:none}.rack-card.active:hover .rack-art img{transform:none}}
.film-perforations{position:absolute;left:0;right:0;height:17px;z-index:18;pointer-events:none;background:repeating-linear-gradient(90deg,transparent 0 10px,#bcb8a6 10px 28px,transparent 28px 42px);background-position-x:var(--film-position,0px);opacity:.8;transition:background-position-x .48s cubic-bezier(.2,.75,.25,1)}
.film-perforations-top{top:7px}.film-perforations-bottom{bottom:7px}.story-rack.dragging .film-perforations{transition:none}.story-rack-shell{border-block:3px solid #716951;background:#090c0f}.story-rack{background:#090c0f}.rack-line-label{top:34px;left:24px;font-size:.7rem}.rack-horizon{display:none}.rack-card{border-radius:1px;border:2px solid #827a65;box-shadow:0 10px 24px #0009;background:#14191e}.rack-card.active{border-color:#dfcb9d;box-shadow:0 0 20px #c5a26922}.rack-navigation{background:#090c0f}.rack-number{color:#e8d4aa}
.reading-plan-heading{display:flex;align-items:center;gap:20px;padding:0 20px 14px}.reading-plan-heading label{display:grid;gap:6px;flex:none;color:#c2d4df;font-size:.75rem}.reading-plan-heading select{background:#142631;color:#eef5fa;border:1px solid #47616f;padding:9px 12px;min-width:190px;font:inherit;border-radius:4px}.reading-plan-heading p{margin:0;max-width:650px;font-size:.75rem;line-height:1.7;color:#8da6b6}
.reading-detail{position:relative;z-index:20;margin:0;padding:18px 24px;border-block:1px solid #4d514b;background:#111b20;color:#d9e4e9}.reading-detail-title{display:flex;align-items:center;gap:12px}.reading-detail-title>span{font-size:.68rem;color:#ead4a5;padding:4px 8px;border:1px solid #7f745c}.reading-detail-title>strong{font-size:.85rem;font-weight:500}.reading-detail p{margin:12px 0;color:#c6d6df;font-size:.82rem;line-height:1.7}.reading-neighbors{display:flex;gap:20px;justify-content:space-between;color:#859eae;font-size:.72rem;line-height:1.6}.reading-detail button{margin-top:12px;padding:6px 0;color:#9edcef;background:transparent;border:0;font:inherit;font-size:.72rem;cursor:pointer}.reading-detail button:hover{color:#e4faff}.reading-detail button:focus-visible,.reading-plan-heading select:focus-visible{outline:2px solid #a5e5f6;outline-offset:3px}
.view-sequence .story-rack{height:360px;min-height:330px;max-height:none}.view-sequence .rack-art{height:135px}.view-sequence .rack-card{top:55%}.view-sequence .rack-caption>strong{font-size:1.12rem}.view-sequence .rack-number{border-radius:2px;background:#201e18;border-color:#c6b381;color:#f8e8bc}.view-sequence .rack-card.active .rack-number{background:#e0cc9f;color:#151713}
@media(max-width:700px){.reading-plan-heading{padding-inline:12px;gap:12px;align-items:stretch;flex-direction:column}.reading-plan-heading label{display:flex;align-items:center;justify-content:space-between}.reading-plan-heading p{font-size:.66rem}.reading-detail{padding:14px 16px}.reading-detail p{font-size:.76rem}.reading-neighbors{gap:10px;font-size:.65rem}.reading-neighbors>span{flex:1}.view-sequence .story-rack{height:335px;min-height:335px}.view-sequence .rack-art{height:120px}.film-perforations{height:12px}.rack-line-label{top:29px;left:16px}}
@media(prefers-reduced-motion:reduce){.film-perforations{transition:none}}
.story-rack.moving .rack-card,.story-rack.dragging .rack-card{transition:none;will-change:transform}
.story-rack.moving .film-perforations{transition:none}
.translation-notice{padding:10px 16px;border-left:2px solid #c1a773;background:#131d23;color:#c7d4da;font-size:.8rem;line-height:1.6}
.guide-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;padding:0 20px 12px;color:#94aab6;font-size:.72rem}.guide-tools button,.guide-context{border:1px solid #596963;background:#16242b;color:#dfcfaa;padding:7px 10px;font:inherit;cursor:pointer}.guide-tools>span{flex-basis:100%;line-height:1.6}.reading-detail-title>small{margin-left:auto;color:#9fb1bb;font-size:.65rem}.guide-connections{border-left:2px solid #c0a56f;padding-left:12px;margin:14px 0}.guide-connections h3{font-size:.78rem;color:#e8d2a4;font-weight:500;margin:0}.guide-connection p{font-size:.72rem;margin:4px 0 12px}.guide-connection button small{margin-left:8px;color:#b9c8ce}.reading-detail button:disabled{opacity:.5;cursor:default}.guide-branches{margin-top:12px;border-top:1px solid #35484d;padding-top:12px;font-size:.72rem}.guide-branches summary{cursor:pointer;color:#a9c4cd}.guide-branches button{display:block}.guide-source{display:inline-block;margin-top:14px;color:#849ba8;font-size:.65rem;text-decoration:underline}.reading-neighbors button{max-width:48%;text-align:left}.guide-tools button:focus-visible,.guide-context:focus-visible,.guide-branches summary:focus-visible{outline:2px solid #a5e5f6;outline-offset:3px}
.story-progress-sync{display:flex;align-items:center;flex-wrap:wrap;gap:10px 18px;margin:0 0 18px;padding:12px 16px;border:1px solid #344952;background:#101d24;color:#abc4cf;font-size:.75rem;line-height:1.6}.story-progress-sync>div{display:grid;gap:3px;flex:1;min-width:220px}.story-progress-sync strong{color:#e1d0ad;font-weight:500}.story-progress-sync button{border:1px solid #68765f;padding:7px 10px;background:#1c2d32;color:#ead9b6;font:inherit;cursor:pointer}.story-progress-sync button:disabled{opacity:.5;cursor:default}.story-progress-sync button:focus-visible{outline:2px solid #a5e5f6;outline-offset:3px}.progress-storage-warning{color:#ebc388}

/* Keep explanatory text secondary to the memories and scene. */
.story-heading{gap:12px;margin-bottom:14px}.story-heading h1{font-size:clamp(1.3rem,2.5vw,2rem)}.story-heading>div>p:last-child{font-size:.75rem;margin-top:5px}
.story-progress-sync{padding:7px 12px;margin-bottom:12px;font-size:.68rem;gap:6px 12px}.story-progress-sync>div{display:flex;flex-wrap:wrap;gap:4px 10px}.story-progress-sync button{padding:4px 8px}
.compact-note{font-size:.7rem;color:#92aab6;line-height:1.6}.compact-note summary{cursor:pointer;width:fit-content;color:#a9c4cd}.compact-note p{margin:6px 0;max-width:75ch}.reading-plan-heading{padding-block:8px;gap:18px}.guide-tools .compact-note{margin-left:auto}
.reading-detail{padding:10px 18px}.reading-detail-title{gap:8px;flex-wrap:wrap}.reading-detail p{font-size:.73rem;margin:6px 0}.guide-description{margin-top:8px}.guide-connections{margin:8px 0;padding-left:10px}.guide-connection p{font-size:.68rem;margin:2px 0 5px}.reading-detail button{margin-top:5px}.guide-source{margin-top:6px}.guide-branches{padding-top:7px;margin-top:7px}.reading-neighbors{gap:12px}
.archive-audio,.archive-audio label,.story-volume{display:flex;align-items:center;gap:7px;font-size:.7rem;color:#aac4cf}.archive-audio{flex-wrap:wrap}.archive-audio input,.story-volume input{width:90px;accent-color:#9bd9e8;cursor:pointer}.archive-audio output,.story-volume output{width:3ch;font-variant-numeric:tabular-nums}.heading-actions{flex-wrap:wrap;justify-content:flex-end}.story-controls{flex-wrap:wrap;gap:8px;font-family:inherit}.story-controls .story-volume{margin-left:auto}.story-note>p{font-size:.7rem}.story-note summary:focus-visible,.compact-note summary:focus-visible{outline:2px solid #a5e5f6;outline-offset:3px}
.story-log-dialog{width:min(760px,calc(100vw - 32px));max-height:80dvh;padding:20px;box-sizing:border-box;border:1px solid #627d89;background:#0b171fee;color:#e3edf2;box-shadow:0 20px 80px #000a}.story-log-dialog::backdrop{background:#02070cc9;backdrop-filter:blur(5px)}.story-log-dialog>header{display:flex;align-items:center;justify-content:space-between;gap:12px}.story-log-dialog h2{font-size:1rem;margin:0}.story-log-dialog button{background:#17323f;color:#d5eaf3;border:1px solid #668793;padding:7px 12px;cursor:pointer}.story-log-title{font-size:.75rem;color:#8faebd;margin:8px 0 16px}.story-log-entries{max-height:55dvh;overflow-y:auto;overscroll-behavior:contain;scrollbar-color:#638596 #13242e;padding-right:8px}.story-log-entries article{padding:12px 14px;margin:0 0 8px;border-left:2px solid #284451;background:#10212b}.story-log-entries article.current{border-color:#a0dced;background:#18313f}.story-log-entries article.choice{border-color:#cbb079}.story-log-entries strong{font-size:.75rem;color:#abdbec}.story-log-entries article.choice strong{color:#dcc49a}.story-log-entries p{margin:6px 0 0;font-size:.9rem;line-height:1.7;white-space:pre-wrap}.story-log-dialog button:focus-visible,.story-log-entries:focus-visible{outline:2px solid #a5e5f6;outline-offset:3px}
@media(max-width:700px){.story-controls{display:flex}.story-controls button,.story-controls span{grid-area:auto}.story-controls .story-volume{margin-left:0;flex:1;justify-content:center}.story-controls button:last-child{margin-left:auto}.heading-actions{justify-content:flex-start}.archive-audio label{font-size:.65rem}.story-log-dialog{padding:14px}.reading-plan-heading{gap:8px}.guide-tools .compact-note{margin-left:0}}


.scene-camera{position:absolute;inset:0;transform-origin:center;pointer-events:none;user-select:none;-webkit-user-select:none}
.portrait-row .portrait{position:absolute;bottom:0;left:50%;width:46%;height:100%;margin-left:0;transform:translateX(-50%)}
.portrait-row .portrait-l{left:27%}.portrait-row .portrait-r{left:73%}.portrait-row .portrait-m{left:50%}
.story-log-dialog{position:fixed;inset:auto;top:50%;left:50%;transform:translate(-50%,-50%);margin:0;max-height:calc(100dvh - 40px);overflow:auto}
.story-ending-dialog{width:min(580px,calc(100vw - 32px));padding:28px;border-top:3px solid #9cdde9}
.story-summary-text{margin:18px 0;padding:16px 18px;border-left:2px solid #a5dce8;background:#132a35;line-height:1.8;overflow-wrap:anywhere}.story-summary-text h3{margin:0 0 8px;color:#a5dce8;font-size:.85rem}.story-summary-text p{margin:0;white-space:pre-wrap}.story-controls .story-skip{color:#efdab3;border-color:#a18b63;margin-left:8px}
.story-ending-dialog h2{font-size:1.35rem}.ending-actions{display:grid;gap:12px;margin-top:20px}
.ending-actions button{padding:13px 16px;text-align:left}.ending-actions .ending-primary{background:#234c5a;border-color:#a5dce8;color:#fff;font-size:.95rem}
.ending-primary strong{display:block;margin-top:7px;font-size:1.1rem}.ending-actions button:focus-visible{outline:2px solid #c2edf5;outline-offset:3px}
.story-ending-dialog button:disabled{opacity:.45;cursor:default}.story-ending-dialog h2:focus{outline:none}
@media(max-width:700px){.portrait-row .portrait{width:53%}.story-ending-dialog{padding:20px}}
/* Glass dialogs keep the scene visible without competing solid panels. */
.story-log-dialog {
  border: 1px solid #ffffff38;
  border-radius: 14px;
  background: #10202b80;
  color: #f4f7fa;
  backdrop-filter: blur(18px);
  box-shadow: 0 16px 56px #0005, inset 0 1px 0 #ffffff12;
}
.story-log-dialog::backdrop { background: #02070c52; backdrop-filter: blur(3px); }
.story-log-dialog > header {
  position: static;
  flex-direction: row;
  min-height: 0;
  margin: 0 0 20px;
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
  text-align: left;
}
.story-log-dialog > header h2 { font-size: 1.1rem; font-weight: 600; }
.story-log-dialog button {
  min-height: 44px;
  border: 1px solid #ffffff38;
  border-radius: 6px;
  background: #ffffff0a;
  color: #f4f7fa;
  font: inherit;
  font-size: .85rem;
  transition: background .15s, border-color .15s;
}
.story-log-dialog button:not(:disabled):hover { background: #ffffff1f; border-color: #ffffff80; }
.story-log-dialog .story-log-title { color: #d0dce5; }
.story-log-dialog .story-summary-text { padding: 12px 0 12px 16px; border-left-color: #ffffff66; background: transparent; }
.story-log-dialog .ending-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; }
.story-log-dialog .ending-actions .ending-primary { background: #ffffff14; border-color: #ffffff70; }
.story-log-dialog .ending-actions .ending-primary:not(:disabled):hover { background: #ffffff26; border-color: #fff; }
.story-log-dialog .ending-primary strong { font-size: .9rem; font-weight: 500; }
.story-log-dialog .story-log-entries article { border-left-color: #ffffff26; background: #ffffff05; }
.story-log-dialog .story-log-entries article.current { border-left-color: #ffffff80; background: #ffffff0f; }
@media(max-width:420px) { .story-log-dialog .ending-actions { grid-template-columns: 1fr; } }

/* Archive chrome follows the album shelf; film details stay inside the reel. */
.archive-console {
  --console-accent: var(--primary-color, #58a6ff);
  --console-edge: rgba(166, 193, 213, .16);
  --console-ink: var(--text-color, #e6edf3);
  --console-muted: var(--text-secondary, #8b949e);
  width: min(1600px, calc(100% - 48px));
  margin: 24px auto 40px;
  color: var(--console-ink);
}
.archive-console .story-heading {
  align-items: center;
  gap: 20px;
  padding: 0 0 16px;
  margin: 0;
  border: 0;
  background: transparent;
  z-index: 35;
}
.archive-console .story-heading > div:first-child { min-width: 0; flex: 1; }
.archive-console .story-heading .eyebrow { color: var(--console-muted); font: 10px monospace; letter-spacing: .22em; }
.archive-console .story-heading h1 { margin: 0; font-size: 1.35rem; font-weight: 600; line-height: 1.4; color: var(--text-color); }
.console-status { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; color: var(--console-muted); font-size: .68rem; line-height: 1.6; }
.console-status-light, .utility-indicator { display: inline-block; flex: none; width: 5px; height: 5px; border-radius: 50%; background: #687585; }
.console-status-light { margin-right: 3px; }
.console-status.needs-attention .console-status-light { background: #e6a971; }
.utility-indicator.enabled { background: var(--console-accent); }
.archive-console .console-utilities { flex-wrap: wrap; align-items: center; gap: 6px; }
.archive-console .console-utilities > button,
.archive-console .console-utilities summary {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 44px;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--console-muted);
  font: inherit;
  font-size: .76rem;
  cursor: pointer;
  transition: background .18s, color .18s;
}
.archive-console .console-utilities > button:hover,
.archive-console .console-utilities summary:hover,
.archive-console .console-utilities details[open] > summary { color: var(--console-ink); background: rgba(166, 193, 213, .08); }
.archive-console .console-utilities > button:disabled { opacity: .45; cursor: default; }
.console-audio { position: relative; }
.archive-console .console-utilities summary { list-style: none; }
.archive-console .console-utilities summary::-webkit-details-marker { display: none; }
.console-audio-panel {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  z-index: 50;
  box-sizing: border-box;
  width: 260px;
  padding: 16px;
  border: 1px solid var(--console-edge);
  border-radius: 12px;
  background: #161e28;
  box-shadow: 0 16px 40px #0007;
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}
.console-audio-panel input { width: 100%; min-width: 0; min-height: 32px; margin: 0; accent-color: var(--console-accent); }
.console-audio-panel button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 44px;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--console-ink);
  font: inherit;
  font-size: .78rem;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.console-audio-panel button:hover { background: rgba(166, 193, 213, .12); }
.archive-source-note {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 20px;
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px solid var(--console-edge);
  color: var(--console-muted);
  font-size: .68rem;
  line-height: 1.6;
}
.archive-sync-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}
.archive-source-note .console-status { font: inherit; }
.archive-source-note a,
.archive-source-note button {
  display: inline-flex;
  align-items: center;
  gap: .25em;
  padding: 0;
  color: inherit;
  font: inherit;
  text-decoration: underline;
}
.archive-source-note button { border: 0; background: transparent; cursor: pointer; }
.archive-source-note button:disabled { opacity: .5; cursor: default; }
.archive-console .reading-route:has(.episode-reading-guide) {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding: 6px 0 0;
}
.archive-console .reading-route .episode-reading-guide {
  flex: 1 1 100%;
  min-width: 0;
  padding: 0;
  border: 0;
}
.episode-storyline-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 4px 0 5px;
  border-block: 1px solid var(--console-edge);
}
.episode-storyline-label {
  display: inline-flex;
  flex: none;
  align-items: baseline;
  gap: 6px;
  color: var(--console-ink);
  font-size: .68rem;
  white-space: nowrap;
}
.episode-storyline-label small {
  color: var(--console-muted);
  font-size: .6rem;
}
.episode-storyline-nav {
  flex: 1 1 auto;
  min-width: 0;
  gap: 4px !important;
  padding: 1px 0 3px !important;
  scrollbar-width: thin;
  scrollbar-color: var(--console-edge) transparent;
}
.episode-storyline-nav button {
  min-height: 28px;
  padding: 4px 7px;
  border-color: var(--console-edge);
  border-radius: 3px;
  background: rgba(13, 17, 23, .36);
  color: var(--console-muted);
  font-size: .64rem;
  line-height: 1.2;
}
.episode-storyline-nav button.current {
  border-color: var(--console-accent);
  background: rgba(88, 166, 255, .12);
  color: var(--console-ink);
}
.episode-storyline-nav button.intersection { color: #dec490; }
.episode-storyline-nav button small {
  display: inline;
  margin: 0 0 0 4px;
  color: inherit;
  font-size: .55rem;
}
.episode-storyline-nav .route-arrow { font-size: .65rem; }
.archive-console .reading-route > .guide-context { min-height: 32px; padding: 5px 10px; }
.archive-console .story-library { padding: 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; overflow: visible; }
.archive-console .projection-controls { position: relative; z-index: 25; padding: 0 0 16px; border: 0; background: transparent; }
.archive-console .projection-controls::after { display: none; }
.archive-console .archive-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 12px 24px; margin: 0; padding: 0; border: 0; }
.archive-console .view-switch { display: flex; flex: none; gap: 24px; padding: 0; border: 0; border-radius: 0; background: transparent; }
.archive-console .view-switch button {
  position: relative;
  min-height: 46px;
  padding: 10px 0 13px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--console-muted);
  font: inherit;
  font-size: .85rem;
  cursor: pointer;
}
.archive-console .view-switch button::before { display: none; }
.archive-console .view-switch button::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 2px; background: transparent; }
.archive-console .view-switch button.active { color: var(--console-ink); background: transparent; }
.archive-console .view-switch button.active::after { background: var(--console-accent); }
.archive-console .view-switch button:hover { color: var(--console-ink); }
.archive-toolbar > span { color: var(--console-muted); font-size: .72rem; }
.console-search { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 180px; max-width: 400px; min-height: 44px; box-sizing: border-box; margin-left: auto; padding: 0 14px; border: 1px solid var(--console-edge); border-radius: 8px; background: rgba(13, 17, 23, .32); color: var(--console-muted); }
.console-search:focus-within { border-color: var(--console-accent); }
.console-search input { box-sizing: border-box; width: 100%; min-width: 0; padding: 11px 0; border: 0; background: transparent; color: var(--console-ink); font: inherit; font-size: .78rem; outline: none; }
.console-search input::placeholder { color: var(--console-muted); opacity: .85; }
.archive-console .filter-toggle { display: inline-flex; flex: none; align-items: center; justify-content: center; gap: 10px; min-height: 44px; padding: 10px 14px; border: 1px solid var(--console-edge); border-radius: 8px; background: transparent; color: var(--console-muted); font: inherit; font-size: .78rem; cursor: pointer; }
.archive-console .filter-toggle:hover, .archive-console .filter-toggle[aria-expanded="true"], .archive-console .filter-toggle.has-filters { color: var(--console-accent); border-color: var(--console-accent); background: rgba(88, 166, 255, .06); }
.filter-toggle .fa-chevron-down { font-size: .6rem; transition: transform .2s; }
.filter-toggle .expanded { transform: rotate(180deg); }
.filter-count { display: grid; place-items: center; min-width: 18px; height: 18px; padding-inline: 2px; box-sizing: border-box; border-radius: 50%; background: var(--console-accent); color: #0d1117; font-size: .65rem; }
.archive-categories { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 24px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--console-edge); }
.archive-categories > button { min-height: 44px; padding: 8px 0; border: 0; border-radius: 0; background: transparent; color: var(--console-muted); font: inherit; font-size: .78rem; cursor: pointer; }
.archive-categories > button:hover, .archive-categories > button.active { color: var(--console-accent); }
.archive-other-category { display: flex; min-width: 0; max-width: 100%; }
.archive-other-category select { min-height: 44px; max-width: 100%; padding: 8px 4px; border: 0; border-radius: 0; background: transparent; color: var(--console-muted); font: inherit; font-size: .78rem; cursor: pointer; }
.archive-other-category.active select { color: var(--console-accent); }
.archive-other-category option { background: #161e28; color: var(--console-ink); }
.archive-console .library-filters { gap: 12px; padding: 12px 0 0; margin: 0; }
.archive-console .advanced-filters { position: static; display: flex; align-items: end; flex-wrap: wrap; max-width: none; margin: 12px 0 4px; padding: 20px; border: 1px solid var(--console-edge); border-radius: 10px; background: rgba(13, 17, 23, .4); box-shadow: none; }
.console-filter { display: grid; gap: 8px; min-width: 0; flex: 1 1 180px; }
.console-filter > span { color: var(--console-muted); font-size: .7rem; }
.archive-console .console-filter select { box-sizing: border-box; width: 100%; max-width: none; min-height: 44px; padding: 10px 12px; border: 1px solid var(--console-edge); border-radius: 6px; background: #131c26; color: var(--console-ink); font: inherit; font-size: .76rem; cursor: pointer; }
.filter-reset { min-height: 44px; padding: 10px 4px; border: 0; background: transparent; color: var(--console-accent); font: inherit; font-size: .75rem; cursor: pointer; }
.archive-console .archive-breadcrumb { padding: 10px 0 0; margin: 0; color: var(--console-muted); font-size: .65rem; line-height: 1.5; }
.archive-console .reading-plan-heading { margin: 0; padding: 18px 0 8px; gap: 16px; }
.archive-console .reading-plan-heading select { min-height: 44px; padding: 8px 12px; border: 1px solid var(--console-edge); border-radius: 6px; background: #131c26; color: var(--console-ink); }
.archive-console .guide-tools { padding: 8px 0; gap: 12px; }
.archive-console .guide-tools button, .archive-console .guide-context { min-height: 44px; border: 0; border-radius: 6px; background: rgba(166, 193, 213, .06); color: var(--console-ink); }
.archive-console .reading-route { padding-inline: 0; }
.archive-console .story-rack-shell { border: 0; background: transparent; overflow: hidden; }
.archive-console .story-rack { height: clamp(420px, calc(100svh - 340px), 620px); min-height: 420px; max-height: none; border-block: 1px solid var(--console-edge); background: rgba(9, 14, 20, .3); }
.archive-console .rack-ambient { opacity: .18; filter: blur(42px) saturate(.85); }
.archive-console .story-rack::after { background: linear-gradient(90deg, #0d151c99, transparent 18% 82%, #0d151c99), linear-gradient(0deg, #0d151c66, transparent 30%); }
.archive-console .film-perforations { height: 11px; opacity: .45; background-image: repeating-linear-gradient(90deg, transparent 0 12px, #c7c1ac 12px 26px, transparent 26px 40px); }
.archive-console .film-perforations-top { top: 9px; }
.archive-console .film-perforations-bottom { bottom: 9px; }
.archive-console .rack-line-label { top: 32px; left: 24px; color: var(--console-muted); font-size: .65rem; }
.archive-console .rack-card { top: 52%; border: 1px solid #60748666; border-radius: 4px; background: #141d26; box-shadow: 0 16px 32px #0005; }
.archive-console .rack-card.active { border-color: #8bb9df99; box-shadow: 0 20px 48px #0007, 0 0 28px #58a6ff0c; }
.archive-console .rack-art { height: clamp(155px, 23vh, 230px); }
.archive-console .rack-art::after { background: linear-gradient(transparent 65%, #141d26); }
.archive-console .rack-number { color: #ddcba1; }
.archive-console .rack-caption { padding: 16px 22px 20px; }
.archive-console .rack-caption > small { color: #91a6b6; }
.archive-console .rack-caption > strong { color: var(--console-ink); font-size: 1.25rem; }
.archive-console .rack-open { color: #a1cef4; border-color: var(--console-edge); }
.archive-console .rack-navigation { padding: 18px 0 8px; gap: 20px; background: transparent; }
.archive-console .rack-navigation button { width: 44px; height: 44px; border: 1px solid var(--console-edge); background: transparent; color: var(--console-ink); }
.archive-console .rack-navigation button:hover:not(:disabled) { background: rgba(88, 166, 255, .1); border-color: var(--console-accent); }
.archive-console .rack-scrubber { padding: 4px 0 16px; color: var(--console-muted); }
.archive-console .rack-scrubber input { width: min(240px, 65%); accent-color: var(--console-accent); }
.archive-console .progress-note { margin-inline: 0; padding-inline: 0; color: var(--console-muted); }
.archive-console button:focus-visible, .archive-console a:focus-visible, .archive-console summary:focus-visible, .archive-console select:focus-visible { outline: 2px solid var(--console-accent); outline-offset: 3px; }
@media (max-width: 700px) {
  .archive-console { width: calc(100% - 32px); margin-top: 20px; }
  .archive-console .story-heading { align-items: flex-start; flex-wrap: wrap; gap: 8px; padding-bottom: 18px; }
  .archive-console .story-heading > div:first-child { flex-basis: 180px; }
  .archive-console .console-utilities { gap: 0; justify-content: flex-end; }
  .archive-console .console-utilities > button { font-size: .7rem; padding-inline: 8px; }
  .archive-console .console-utilities .archive-back { flex-basis: 100%; }
  .archive-console .archive-toolbar { gap: 12px; }
  .archive-console .view-switch { flex-basis: 100%; gap: 24px; }
  .console-search { flex: 1; min-width: 0; max-width: none; margin: 0; }
  .console-search input { font-size: .72rem; }
  .archive-console .filter-toggle { padding-inline: 12px; }
  .archive-categories { gap: 0 18px; margin-top: 12px; padding-top: 8px; }
  .archive-categories > button, .archive-other-category select { font-size: .72rem; }
  .archive-console .advanced-filters { padding: 14px; gap: 14px; }
  .console-filter { flex-basis: 100%; }
  .archive-console .story-rack { height: 420px; min-height: 420px; }
  .archive-console .rack-art { height: 175px; }
  .archive-console .rack-caption { padding: 14px 16px 18px; }
  .archive-console .rack-caption > strong { font-size: 1.1rem; }
  .archive-console .rack-line-label { left: 16px; }
  .archive-console .reading-plan-heading { flex-wrap: wrap; }
  .archive-console .reading-plan-heading label { flex-wrap: wrap; }
  .episode-storyline-strip { align-items: flex-start; flex-direction: column; gap: 3px; }
  .episode-storyline-nav { width: 100%; }
}
@media (max-width: 420px) {
  .archive-console .story-heading > div:first-child { flex-basis: 100%; }
  .archive-console .console-utilities { width: 100%; justify-content: flex-start; }
  .console-audio-panel { left: 0; right: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .archive-console .film-perforations, .archive-console .filter-toggle .fa-chevron-down { transition: none; }
}

/* Film archive: the selected frame, line index and chapter notes share one surface. */
.story-page {
  --console-accent: var(--primary-color, #58a6ff);
  --console-edge: #4d88b04d;
  --console-ink: #e2edf5;
  --console-muted: #a0b5c4;
  --text-color: var(--console-ink);
  --text-secondary: var(--console-muted);
}
.archive-console .guide-tools button {
  border-color: var(--console-edge);
  background: #132c3b;
  color: var(--console-ink);
}
.film-archive .story-line-rail button { color: var(--console-ink); }
.film-archive .story-line-rail small,
.archive-console .rack-line-label,
.archive-console .rack-caption > small,
.archive-console .rack-caption .collection-open { color: var(--console-muted); }
.archive-console .story-line-layout.with-line-rail {
  position: relative;
  --story-line-rail-width: clamp(170px, 23%, 270px);
  --reader-width: clamp(74px, 8.5vw, 120px);
  --reader-height: clamp(200px, 21vw, 288px);
  --player-frame-height: 450px;
  --loaded-reel-scale: 2.2;
  grid-template-columns: var(--story-line-rail-width) var(--reader-width) minmax(0, 1fr);
  --archive-column-gap: 8px;
  column-gap: var(--archive-column-gap);
}
.archive-console .story-line-layout.with-line-rail::before {
  content: '';
  grid-area: 1 / 2 / 2 / 4;
  height: var(--player-frame-height);
  box-sizing: border-box;
  border: 1px solid #4b819f;
  border-radius: 18px;
  background:
    radial-gradient(ellipse at 12% 0%, #59acdf33, transparent 42%),
    linear-gradient(160deg, #183e56dc, #091a28f0 68%, #15354be8),
    url('/images/story-player-brass.jpg') center / cover no-repeat,
    #142838;
  box-shadow: inset 0 0 0 3px #07141fa8, inset 0 0 0 4px #78b8df40, 0 14px 28px #0007;
  pointer-events: none;
}
.with-line-rail > .story-line-rail { grid-area: 1 / 1; }
.with-line-rail > .story-reel-reader { grid-area: 1 / 2; }
.with-line-rail > :is(.story-rack-shell, .story-rack-standby, .library-empty) { grid-area: 1 / 3; }
.story-rack-content { position: absolute; inset: 0; }
.archive-console .story-line-rail {
  height: var(--player-frame-height);
  max-height: var(--player-frame-height);
  box-sizing: border-box;
  padding: 4px 10px 4px 0;
  border: 0;
  scrollbar-width: thin;
  scrollbar-color: #477691 #101e29;
}
.story-line-rail button {
  position: relative;
  display: flex;
  align-items: center;
  isolation: isolate;
  --film-edge: 26px;
  overflow: hidden;
  min-height: 76px;
  margin-bottom: 7px;
  padding: 0;
  border: 0;
  background: transparent;
}
.story-line-caption {
  position: relative;
  display: grid;
  gap: 3px;
  padding: 0 10px;
}
.story-line-rail strong { font-size: 1rem; font-weight: 500; }
.story-line-rail button:hover {
  color: #c7e6ff;
}
.story-line-list-move { transition: transform .18s ease-out; }
.story-line-list-enter-active { transition: opacity .18s ease-out; }
.story-line-list-enter-from { opacity: 0; }
.story-line-list-leave-active {
  position: absolute !important;
  opacity: 0;
  pointer-events: none;
}
.story-line-rail button > .story-line-reel {
  position: absolute;
  inset: 0;
  display: block;
  margin: 0;
  z-index: 1;
  pointer-events: none;
}
.story-reel-film {
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: center;
  width: calc(100% - var(--film-edge));
  min-height: inherit;
  box-sizing: border-box;
  margin-left: var(--film-edge);
  padding: 12px 0 12px 4px;
  border-block: 1px solid #537990;
  background:
    repeating-linear-gradient(90deg, transparent 0 5px, #789aad 5px 11px, transparent 11px 16px) left 3px / 100% 5px no-repeat,
    repeating-linear-gradient(90deg, transparent 0 5px, #789aad 5px 11px, transparent 11px 16px) left bottom 3px / 100% 5px no-repeat,
    #152936;
  clip-path: inset(0);
}
.story-reel-film img,
.story-reel-film::before {
  position: absolute;
  inset: 11px 0;
  width: 100%;
  height: calc(100% - 22px);
}
.story-reel-film img { z-index: -2; object-fit: cover; }
.story-reel-film::before {
  content: '';
  z-index: -1;
  background: linear-gradient(90deg, #121719f2, #12171973);
}
.story-line-rail button.reel-retracting .story-reel-film {
  animation: reel-wind-in var(--reel-retract-duration) cubic-bezier(.28, .75, .35, 1) both;
}
.story-line-rail button.reel-retracting .story-reel-film::after {
  content: '';
  position: absolute;
  z-index: 1;
  inset: 0 auto 0 100%;
  width: 18px;
  border-radius: 45% 0 0 45%;
  background: linear-gradient(90deg, transparent, #0a1923aa 40%, #8cc9ed99 78%, #1a394d);
  transform: translateX(-100%);
  animation:
    reel-wind-edge var(--reel-retract-duration) cubic-bezier(.28, .75, .35, 1) both,
    reel-wind-glint var(--reel-retract-duration) ease-in both;
}
@keyframes reel-wind-in {
  from { clip-path: inset(0); }
  to { clip-path: inset(0 100% 0 0); }
}
@keyframes reel-wind-edge {
  from { left: 100%; }
  to { left: 0; }
}
@keyframes reel-wind-glint {
  0%, 55% { width: 18px; opacity: 1; }
  100% { width: 2px; opacity: 0; }
}
.story-line-rail button.reel-retracting .story-reel-canister {
  opacity: 0;
  transition: opacity 0s var(--reel-retract-duration);
}
.story-line-reel .story-reel-canister { left: 3px; width: 34px; height: 62.33px; }
.story-reel-canister {
  position: absolute;
  top: 50%;
  left: 8px;
  width: 24px;
  height: 44px;
  box-sizing: border-box;
  background: url('/images/story-film-cartridge-blue.png') center / contain no-repeat;
  filter: drop-shadow(0 2px 3px #000a);
  transform: translateY(-50%);
}
.story-reel-flight { pointer-events: none !important; transform-origin: center !important; }
.story-reel-reader {
  position: relative;
  align-self: start;
  z-index: 32;
  width: var(--reader-width);
  height: var(--player-frame-height);
  box-sizing: border-box;
  pointer-events: none;
}
.story-reel-reader-shell {
  position: absolute;
  inset: 50% 8% auto 16%;
  height: var(--reader-height);
  transform: translateY(-50%);
  display: block;
  border-radius: 12px;
}
.story-reel-reader-shell::before {
  content: '';
  position: absolute;
  top: 7px;
  right: 6px;
  left: 6px;
  height: 6px;
  background: radial-gradient(circle at 3px 50%, #b29b6e 1px, #151719 2px, transparent 3px),
    radial-gradient(circle at calc(100% - 3px) 50%, #b29b6e 1px, #151719 2px, transparent 3px);
}
.story-reel-reader-shell::after {
  content: '';
  position: absolute;
  right: 6px;
  bottom: 6px;
  left: 6px;
  height: 1px;
  background: #c4aa6c44;
}
.story-reel-reader-slot {
  position: absolute;
  inset: 8% 5% 21%;
  overflow: hidden;
  border: 1px solid #608aa2;
  border-radius: 14px;
  background: linear-gradient(90deg, #07111a 8%, #294353 10% 14%, #0b1720 17% 83%, #294353 86% 90%, #07111a 92%);
  box-shadow: inset 0 0 14px 4px #000, 0 0 0 3px #0d1922, 0 0 0 4px #547a9288;
}
.story-reel-reader-slot::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, #0b0b0ce8 0 20%, #b7a28229 40%, #0b0b0c9c 72%, #080909e8 92%);
}
.story-reel-reader-latch {
  position: absolute;
  left: -18px;
  bottom: 17%;
  width: 58%;
  height: 13px;
  border: 1px solid #608aa2;
  border-radius: 4px 2px 2px 4px;
  background:
    linear-gradient(#648a9e, #335164 48%, #152a39 55%);
  box-shadow: 0 4px 6px #0009;
  transform-origin: right center;
  transition: transform .2s ease-out;
}
.story-reel-reader.loaded .story-reel-reader-latch { transform: translateX(5px) rotate(-8deg); }
.story-reel-reader-slot .story-reel-canister {
  top: 50%;
  left: 50%;
  opacity: 0;
  transform: translate(-50%, -50%) scale(var(--loaded-reel-scale));
  transition: opacity .16s ease;
}
.story-reel-reader.loaded .story-reel-reader-slot .story-reel-canister {
  opacity: 1;
}
.story-reel-reader-controls {
  position: absolute;
  inset: auto 14% 8%;
  display: flex;
  align-items: center;
  gap: 5px;
  height: 8px;
}
.story-reel-reader-aperture {
  flex: 0 0 6px;
  height: 6px;
  border-radius: 50%;
  background: #36566d;
  box-shadow: 0 0 0 2px #101112;
}
.story-reel-reader-grille {
  flex: 1;
  height: 7px;
  background: repeating-linear-gradient(90deg, #090a0b 0 2px, #77664d 2px 3px, transparent 3px 5px);
}
.story-reel-reader.loaded .story-reel-reader-aperture { background: var(--console-accent); box-shadow: 0 0 8px var(--console-accent); }
.archive-console .story-rack { height: 450px; min-height: 450px; border-color: #ac98764d; background: #10171bb3; }
.with-line-rail > :is(.story-rack-shell, .story-rack-standby) {
  position: relative;
  align-self: start;
  min-width: 0;
  margin: 9px 9px 9px 0;
}
.archive-console .with-line-rail > .story-rack-shell {
  border: 1px solid var(--console-edge);
  border-radius: 12px;
  background: #101e29;
}
.archive-console .with-line-rail .story-rack-shell > .story-rack {
  border: 0;
  border-radius: 0;
}
.archive-console .with-line-rail .story-rack {
  height: calc(var(--player-frame-height) - 18px);
  min-height: calc(var(--player-frame-height) - 18px);
  box-sizing: border-box;
  border-color: var(--console-edge);
  border-radius: 12px;
  background: #101e29;
  box-shadow: inset 0 0 16px #58a6ff1a;
}
.story-rack-standby {
  display: grid;
  place-items: center;
  padding: 24px;
  color: var(--console-ink);
  text-align: center;
}
.archive-console .rack-card { width: min(420px, calc(100% - 56px)); border-color: #9b9d9577; border-radius: 2px; background: #171d20; }
.archive-console .rack-card.active { border-color: #efd39c; box-shadow: 0 0 0 1px #c5aa7266, 0 0 20px #e4c17a33, 0 16px 36px #0008; }
.archive-console .rack-art { height: 195px; }
.archive-console .with-line-rail .rack-card:not(.rack-bridge) {
  width: min(720px, calc(100% - 40px));
  border-radius: 6px;
}
.archive-console .with-line-rail .rack-card:not(.rack-bridge) .rack-art { height: 228px; }
.archive-console .story-line-layout.episode-layout .rack-card:not(.rack-bridge) {
  width: min(720px, calc(100% - 40px));
  border-radius: 6px;
}
.archive-console .story-line-layout.episode-layout .rack-card:not(.rack-bridge) .rack-art { height: 228px; }
.archive-console .rack-art::after { background: linear-gradient(transparent 45%, #171d20); }
.archive-console .rack-caption { padding: 10px 20px 14px; }
.archive-console .rack-caption > strong { font-family: Georgia, 'Noto Serif TC', serif; font-size: 1.5rem; }
.archive-console .rack-open { color: #f0d8a5; border-color: #bfa77566; }
.archive-console .rack-number { border-color: #bfa775; background: #1b2024e6; color: #f1d7a2; }
.archive-console .rack-card { border-color: var(--console-edge); background: #102432; }
.archive-console .rack-card.active {
  border-color: var(--console-accent);
  box-shadow: 0 0 0 1px #58a6ff55, 0 0 22px #58a6ff40, 0 16px 36px #0008;
}
.archive-console .rack-art::after { background: linear-gradient(transparent 45%, #102432); }
.archive-console .rack-number { border-color: var(--console-edge); background: #102432e6; color: var(--console-ink); }
.archive-console .rack-card.active .rack-number { background: var(--console-accent); color: #0d1c27; }
.archive-console .rack-open { color: #a1cef4; border-color: var(--console-edge); }
.archive-console .film-perforations {
  background-image: repeating-linear-gradient(90deg, transparent 0 12px, #8fadc0 12px 26px, transparent 26px 40px);
}
.archive-console .film-perforations { opacity: .65; }
.archive-console .rack-navigation { padding-top: 10px; }
.archive-console .rack-navigation button { border-color: #a58f65; color: #eed6a3; border-radius: 2px; }
.archive-console .rack-scrubber input { accent-color: #dfbe7e; }
.archive-chapter-summary {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) auto;
  align-items: center;
  gap: 18px;
  padding: 20px;
  border-block: 1px solid #b49d694d;
  background: linear-gradient(120deg, #263139b3, #11191ee6);
  overflow-wrap: anywhere;
}
.archive-chapter-summary > div { display: grid; gap: 8px; }
.archive-chapter-summary small { color: #dec490; }
.archive-chapter-summary strong { font-size: 1.2rem; font-family: Georgia, 'Noto Serif TC', serif; }
.archive-chapter-summary p { color: #b8c0c4; font-size: .75rem; line-height: 1.8; margin: 0; }
.archive-chapter-summary button { min-height: 44px; padding: 8px 12px; border: 1px solid #bca475; background: #172027; color: #f1ddb4; cursor: pointer; font: inherit; font-size: .75rem; }
.archive-chapter-summary button:disabled { opacity: .45; cursor: default; }
.archive-console .reading-detail { padding: 12px 20px; }
.reading-detail > summary { cursor: pointer; font-size: .75rem; color: #c8b78f; }
.archive-console .story-rack {
  border-color: var(--console-edge);
  border-radius: 12px;
  background: #101e29;
}
.archive-console .rack-navigation button,
.archive-chapter-summary button {
  border-color: var(--console-edge);
  background: #132c3b;
  color: var(--console-ink);
  border-radius: 6px;
}
.archive-console .rack-scrubber input { accent-color: var(--console-accent); }
.archive-chapter-summary {
  border-color: var(--console-edge);
  background: #101e29;
}
.archive-chapter-summary small,
.reading-detail > summary { color: var(--console-muted); }
.story-page:not(.archive-console) {
  width: min(1600px, calc(100% - 48px));
  margin: 24px auto 32px;
}
.story-shell { border-color: var(--console-edge); background: #0d1924; }
.story-controls { background: #101e29; color: var(--console-muted); }
.story-controls button,
.story-controls .story-skip,
.story-page .heading-actions button {
  border-color: var(--console-edge);
  background: #132c3b;
  color: var(--console-ink);
  border-radius: 6px;
}
.story-controls button:focus-visible,
.story-page .heading-actions button:focus-visible { outline: 2px solid var(--console-accent); outline-offset: 2px; }
.story-volume input { accent-color: var(--console-accent); }
@media (max-width: 700px) {
  .story-page:not(.archive-console) { width: calc(100% - 24px); margin-block: 12px 24px; }
  .archive-console .story-line-layout.with-line-rail {
    --story-line-rail-width: 100px;
    --reader-width: 38px;
    --reader-height: 130px;
    --loaded-reel-scale: 1.15;
    --archive-column-gap: 5px;
  }
  .archive-console .story-line-rail { padding-right: 4px; }
  .story-line-rail button { min-height: 70px; --film-edge: 20px; }
  .story-line-caption { padding-inline: 7px; }
  .story-line-reel .story-reel-canister { width: 26px; height: 47.67px; }
  .story-line-rail strong { font-size: .8rem; }
  .archive-console .rack-art { height: 155px; }
  .archive-console .with-line-rail .rack-card:not(.rack-bridge) .rack-art { height: 155px; }
  .archive-console .story-line-layout.episode-layout .rack-card:not(.rack-bridge) { width: min(720px, calc(100% - 32px)); }
  .archive-console .story-line-layout.episode-layout .rack-card:not(.rack-bridge) .rack-art { height: 155px; }
  .story-reel-reader-latch { left: -4px; }
  .archive-console .rack-caption { padding: 10px 12px; }
  .archive-console .rack-caption > strong { font-size: 1rem; }
  .archive-chapter-summary { grid-template-columns: 1fr; gap: 10px; padding: 12px; }
}
@media (min-height: 540px) {
  .archive-console:not(.film-archive) {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-height: 0;
    margin-block: 8px 10px;
  }
  .archive-console:not(.film-archive) > .story-heading { flex: none; margin-bottom: 4px; padding-bottom: 4px; }
  .archive-console:not(.film-archive) > .archive-screen {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-height: 0;
    overflow: auto;
  }
  .archive-console:not(.film-archive) .story-library {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
    margin-bottom: 0;
  }
  .archive-console:not(.film-archive) .projection-controls { flex: none; padding-bottom: 6px; }
  .archive-console:not(.film-archive) .story-line-layout,
  .archive-console:not(.film-archive) .story-rack-shell {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
  }
  .archive-console:not(.film-archive) .story-rack-shell { overflow: auto; }
  .archive-console:not(.film-archive) .story-rack {
    flex: 1 0 230px;
    height: auto;
    min-height: 230px;
    max-height: none;
    container-type: size;
  }
  .archive-console:not(.film-archive) .rack-card {
    top: 50%;
    display: flex;
    flex-direction: column;
    width: min(420px, calc(100% - 40px));
    max-height: calc(100cqh - 48px);
  }
  .archive-console:not(.film-archive) .rack-art { flex: 1 1 auto; min-height: 0; aspect-ratio: 16 / 9; height: auto; }
  .archive-console:not(.film-archive) .rack-caption { flex: none; padding-block: 6px 8px; }
  @container (max-height: 350px) and (min-width: 420px) {
    .archive-console:not(.film-archive) .rack-card {
      flex-direction: row;
      align-items: center;
    }
    .archive-console:not(.film-archive) .rack-art { flex: 0 0 48%; }
    .archive-console:not(.film-archive) .rack-caption {
      flex: 1 1 0;
      min-width: 0;
      padding-inline: 12px;
    }
  }
  @container (max-height: 350px) and (max-width: 419px) {
    .archive-console:not(.film-archive) .rack-card { height: calc(100cqh - 48px); }
  }
  .archive-console:not(.film-archive) .archive-chapter-summary { padding-block: 8px; }
  .archive-console:not(.film-archive) .progress-note { margin-block: 4px 0; }
  .archive-console .collection-browser .archive-categories { margin-top: 6px; padding-top: 2px; }
  .archive-console .collection-browser .rack-card { flex-direction: column; align-items: stretch; }
  .archive-console .collection-browser .rack-art { flex: 1 1 auto; }
  .archive-console .collection-browser .rack-caption { flex: none; }
  .archive-console.film-archive {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-height: 0;
    margin-block: 8px 10px;
  }
  .archive-console.film-archive > .story-heading { flex: none; margin-bottom: 8px; padding-bottom: 0; }
  .film-archive > .archive-screen,
  .film-archive .story-library {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-height: 0;
  }
  .film-archive .story-library { margin-bottom: 0; }
  .archive-console.film-archive .projection-controls { flex: none; padding-bottom: 6px; }
  .archive-console.film-archive .with-line-rail {
    --player-frame-height: 100%;
    flex: 1 1 0;
    min-height: 0;
    grid-template-rows: minmax(0, 1fr);
  }
  .film-archive .with-line-rail > :is(.story-rack-shell, .story-rack-standby) {
    align-self: stretch;
  }
  .archive-console.film-archive .with-line-rail .story-rack {
    height: 100%;
    min-height: 0;
    max-height: none;
    container-type: size;
  }
  .archive-console.film-archive .with-line-rail > .story-rack.story-rack-standby {
    height: auto;
  }
  /* Episode 閱讀視窗使用完整直式卡片；不要套用短容器的左右壓縮規則。 */
  .archive-console:not(.film-archive) .story-line-layout.episode-layout {
    display: flex;
    --episode-rack-height: clamp(420px, calc(100svh - 330px), 560px);
    flex: 0 0 var(--episode-rack-height);
    flex-direction: column;
    min-height: var(--episode-rack-height);
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .story-rack-shell {
    display: block;
    flex: 0 0 var(--episode-rack-height);
    height: var(--episode-rack-height);
    min-height: var(--episode-rack-height);
    overflow: hidden;
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .story-rack {
    height: 100%;
    min-height: 0;
    max-height: none;
    container-type: normal;
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .rack-card:not(.rack-bridge) {
    top: 50%;
    display: flex;
    flex-direction: column;
    height: min(420px, calc(100% - 36px));
    max-height: calc(100% - 36px);
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .rack-art {
    flex: 1 1 auto;
    min-height: 150px;
    max-height: 220px;
    aspect-ratio: auto;
    height: auto;
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .rack-caption {
    flex: 0 0 auto;
    padding-block: 8px 10px;
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .rack-open {
    margin-top: 8px;
    padding-top: 7px;
  }
  .film-archive .story-reel-reader-shell { max-height: 88%; }
  .archive-console.film-archive .with-line-rail .rack-card:not(.rack-bridge) {
    top: 50%;
    display: flex;
    flex-direction: column;
    height: min(560px, calc(100cqh - 56px));
  }
  .archive-console.film-archive .with-line-rail .rack-card:not(.rack-bridge) .rack-art {
    flex: 1 1 0;
    min-height: 0;
    height: auto;
  }
  .film-archive .rack-caption { flex: 0 0 auto; }
  .film-archive .rack-caption { padding-block: 7px 9px; }
  .film-archive .rack-caption > small { margin-bottom: 3px; }
  .film-archive .rack-caption .collection-open { margin-top: 4px; }
  .film-archive .rack-open { margin-top: 6px; padding-top: 6px; }
}
@media (max-width: 700px) {
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .story-rack {
    height: 420px;
    min-height: 420px;
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout {
    --episode-rack-height: 420px;
    flex-basis: var(--episode-rack-height);
    min-height: var(--episode-rack-height);
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .story-rack-shell {
    flex-basis: var(--episode-rack-height);
    height: var(--episode-rack-height);
    min-height: var(--episode-rack-height);
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .rack-card:not(.rack-bridge) {
    width: min(720px, calc(100% - 32px));
  }
  .archive-console:not(.film-archive) .story-line-layout.episode-layout .rack-art {
    height: 155px;
    max-height: 155px;
  }
}
@media (min-width: 701px) {
  .archive-console.film-archive,
  .film-archive > .archive-screen,
  .film-archive .story-library { flex: 1 0 auto; }
  .archive-console.film-archive > .story-heading { flex-wrap: nowrap; align-items: center; }
  .archive-console.film-archive > .story-heading > div:first-child { flex: 0 0 auto; }
  .film-archive > .story-heading > .console-utilities { margin-left: auto; }
  .film-archive .story-library { container-type: inline-size; }
  .archive-console.film-archive .with-line-rail {
    --story-line-rail-width: clamp(170px, 23cqw, 270px);
    --archive-screen-width: calc(100cqw - var(--story-line-rail-width) - var(--reader-width) - 2 * var(--archive-column-gap) - 9px);
    --player-frame-height: max(340px, calc(var(--archive-screen-width) * 9 / 16 + 18px));
    flex: none;
  }
}
/* Performance uses the archive palette and shares the viewport with its controls. */
.story-page.player-console { display: flex; flex: 1 1 0; flex-direction: column; min-height: 0; margin: 8px auto 10px; }
.player-console .story-heading { flex: none; align-items: center; margin: 0 0 8px; gap: 12px; }
.player-console .story-heading > div:first-child { min-width: 0; }
.player-console .story-heading h1 { margin: 0; color: var(--console-ink); font-size: clamp(1rem, 1.5vw, 1.3rem); line-height: 1.4; overflow-wrap: anywhere; }
.player-console .story-heading .eyebrow { margin: 0 0 2px; color: var(--console-muted); font-size: .65rem; letter-spacing: .06em; }
.player-console .heading-actions { flex: none; gap: 10px; }
.player-console .heading-actions a { font-size: .75rem; }
.player-console .heading-actions button, .player-console .story-controls button { min-height: 36px; padding: 7px 12px; border: 1px solid var(--console-edge); border-radius: 6px; background: #102432aa; color: var(--console-ink); font: inherit; font-size: .75rem; }
.player-console button:not(:disabled):hover { border-color: var(--console-accent); background: #58a6ff18; }
.player-console button:focus-visible, .player-console summary:focus-visible { outline: 2px solid var(--console-accent); outline-offset: 2px; }
.player-console > .archive-screen { display: flex; flex: 1 1 0; flex-direction: column; min-height: 0; }
.player-console .story-shell { display: flex; flex: 1 1 0; flex-direction: column; min-height: 0; border-color: var(--console-edge); background: #102432a6; box-shadow: 0 12px 32px #0004; }
.player-console .stage-wrap { display: grid; grid-template-rows: minmax(0, 1fr); flex: 1 1 0; min-height: 0; padding-block: 22px 0; border: 0; background: #091620; }
.player-console .stage-wrap::before { height: 9px; top: 7px; background: repeating-linear-gradient(90deg, transparent 0 12px, #8fadc0 12px 26px, transparent 26px 40px); }
.player-console .stage-wrap::after { display: none; }
.player-console .story-overlay-controls { position: absolute; z-index: 6; inset: 34px 12px auto; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; pointer-events: none; }
.player-console .story-overlay-controls button { min-height: 44px; padding: 10px 16px; border: 0; border-radius: 0; background: transparent; color: #fff; font: inherit; font-size: .9rem; font-weight: 600; letter-spacing: .12em; text-shadow: 0 1px 4px #000, 0 0 12px #000b; box-shadow: none; cursor: pointer; pointer-events: auto; }
.player-console .story-overlay-controls button:not(:disabled):hover { background: transparent; color: #fff; text-decoration: underline; text-underline-offset: 5px; }
.player-console .story-overlay-controls button:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.player-console .story-overlay-controls button:disabled { opacity: .45; cursor: default; }
.player-console .story-stage { height: 100%; min-height: 0; aspect-ratio: auto; }
.player-console .story-dialogue-panel { position: absolute; z-index: 5; inset: auto 2% 12px; min-height: 0; pointer-events: none; }
.player-console :is(.dialogue-box, .decision-box, .end-box) { position: relative; inset: auto; box-sizing: border-box; margin: 0; border: 1px solid var(--console-edge); border-top-color: var(--console-accent); border-radius: 8px; box-shadow: 0 8px 24px #0005; background: linear-gradient(120deg, #102432d9, #0d1924b8); backdrop-filter: blur(8px); pointer-events: auto; }
.player-console .stage-wrap.video-mode { grid-template-rows: minmax(0, 1fr) auto; }
.player-console .video-mode .story-dialogue-panel { position: relative; inset: auto; }
.player-console .dialogue-box { min-height: 125px; padding: 14px 24px 28px; }
.player-console .speaker { color: var(--console-accent); font-size: .85rem; }
.player-console .dialogue-box p { margin: 8px 0 0; max-height: 90px; overflow-y: auto; font-size: clamp(.95rem, 1.3vw, 1.15rem); line-height: 1.6; }
.player-console .continue-hint { bottom: 7px; font-size: .65rem; color: var(--console-muted); }
.player-console :is(.decision-box, .end-box) { max-height: 220px; overflow-y: auto; padding: 12px 24px; }
.player-console .story-controls { flex: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px; background: #102432cc; }
.player-console .story-line-progress { margin-right: auto; padding-inline: 6px; font-size: .65rem; color: var(--console-muted); }
.player-console .story-controls .story-skip { margin-left: 0; }
.player-console .episode-navigation { flex: none; padding: 6px 12px; gap: 8px; font-size: .65rem; border-color: var(--console-edge); background: #0d1924aa; }
.player-console .episode-navigation button { padding: 6px 10px; min-height: 32px; border: 1px solid var(--console-edge); border-radius: 5px; background: transparent; color: var(--console-muted); font: inherit; }
.player-console .story-note { flex: none; margin: 0; padding: 6px 12px; font-size: .7rem; }
.player-console .translation-notice { flex: none; margin: 0 0 6px; padding: 5px 10px; font-size: .65rem; }
.player-sync-menu, .player-credits { position: relative; }
.player-console :is(.player-sync-menu, .player-credits) > summary { display: flex; align-items: center; gap: 6px; min-height: 36px; box-sizing: border-box; padding: 7px 10px; border: 1px solid var(--console-edge); border-radius: 6px; font-size: .7rem; color: var(--console-muted); cursor: pointer; list-style: none; }
.player-console summary::-webkit-details-marker { display: none; }
.player-console .needs-attention .console-status-light { background: #e6a971; }
.player-popover { position: absolute; z-index: 60; right: 0; box-sizing: border-box; width: min(340px, calc(100vw - 48px)); max-height: 50svh; overflow-y: auto; padding: 16px; border: 1px solid var(--console-edge); border-radius: 10px; background: #102432f5; backdrop-filter: blur(16px); box-shadow: 0 12px 36px #0008; }
.player-sync-menu .player-popover, .player-credits .player-popover { top: calc(100% + 8px); margin: 0; }
.player-credits p { margin: 0; font-size: .75rem; line-height: 1.7; }
.player-volume-control { display: flex; align-items: center; gap: 6px; margin-left: auto; }
.player-console .story-controls .player-mute { flex: none; min-width: 44px; min-height: 44px; margin: 0; padding: 8px; border: 0; background: transparent; color: var(--console-ink); }
.player-volume-control input { width: clamp(80px, 12vw, 140px); min-height: 32px; margin: 0; accent-color: var(--console-accent); }
@media (max-width: 700px), (max-height: 539px) {
  .story-page.player-console { flex: none; margin-block: 12px 20px; }
  .player-console .story-heading { flex-wrap: wrap; }
  .player-console .heading-actions { width: 100%; justify-content: flex-end; flex-wrap: wrap; }
  .player-console .story-stage { height: clamp(340px, 62svh, 540px); aspect-ratio: auto; }
  .player-console .stage-wrap { flex: none; grid-template-rows: auto; }
  .player-console .dialogue-box { min-height: 115px; padding-inline: 16px; }
  .player-console .dialogue-box p { max-height: 120px; }
  .player-console .story-controls { justify-content: flex-start; }
  .player-console .story-controls button { flex: 1 0 auto; }
  .player-console .episode-navigation { flex-wrap: wrap; }
  .player-console .episode-navigation > span { order: -1; flex-basis: 100%; }
  .player-console .player-popover { position: fixed; inset: auto 16px 20px; width: auto; max-height: 55svh; }
}
/* Desktop episode controls share a compact header so the reel fits the viewport. */
.active-filter-strip { display: flex; align-items: center; gap: 6px; height: 30px; overflow-x: auto; white-space: nowrap; scrollbar-width: thin; color: var(--console-muted); font-size: .65rem; }
.active-filter-strip > span { opacity: .7; }
.active-filter-strip button { flex: none; padding: 3px 8px; border: 1px solid var(--console-edge); border-radius: 4px; background: #58a6ff15; color: var(--console-ink); font: inherit; cursor: pointer; }
.active-filter-strip button:hover { border-color: var(--console-accent); }
.archive-console .collection-browser .archive-toolbar { gap: 10px; }
.archive-console .collection-browser .console-search { max-width: 360px; }
.archive-console .collection-browser .archive-breadcrumb { display: none; }
@media (min-width: 701px) {
  .archive-console.film-archive .collection-browser .with-line-rail {
    --player-frame-height: max(300px, min(calc(var(--archive-screen-width) * 9 / 16 + 18px), calc(100svh - 390px)));
  }
}
.archive-console .projection-controls .advanced-filters {
  position: absolute;
  top: 100%;
  right: 0;
  z-index: 40;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  box-sizing: border-box;
  width: min(600px, 100%);
  max-height: min(440px, calc(100svh - 260px));
  overflow-y: auto;
  margin: 0;
  padding: 18px;
  gap: 16px;
  background: #102432f5;
  backdrop-filter: blur(16px);
  box-shadow: 0 16px 36px #0008;
}
.advanced-filters .filter-panel-actions { grid-column: 1 / -1; display: flex; justify-content: flex-end; align-items: center; gap: 16px; }
.filter-done { min-height: 36px; padding: 6px 20px; border: 1px solid var(--console-accent); border-radius: 6px; background: #58a6ff22; color: var(--console-ink); font: inherit; font-size: .75rem; cursor: pointer; }
@media (max-width: 420px) {
  .archive-console .projection-controls .advanced-filters { grid-template-columns: 1fr; max-height: calc(100svh - 240px); }
}
.category-reel-rail button[aria-pressed="true"] .story-reel-film { box-shadow: inset 0 0 0 1px var(--console-accent); }
.archive-console .operator-index { padding: 4px 10px 4px 0; }
.archive-console .operator-index button { display: flex; align-items: center; gap: 10px; min-height: 64px; margin: 0 0 5px; padding: 8px; border: 1px solid var(--console-edge); border-radius: 6px; background: #102432aa; }
.archive-console .operator-index button[aria-pressed="true"] { border-color: var(--console-accent); background: #58a6ff20; }
.operator-index img { width: 44px; height: 48px; object-fit: contain; flex: none; }
.operator-index span { display: grid; gap: 4px; min-width: 0; }
.operator-index strong { font-size: .85rem; }
.operator-index small { color: var(--console-muted); font-size: .65rem; }
.archive-console .operator-index .operator-index-back { min-height: 36px; position: sticky; top: 0; z-index: 2; background: #102432; }
.operator-read-filter { min-height: 40px; padding: 8px; border: 1px solid var(--console-edge); border-radius: 6px; color: var(--console-ink); background: #102432; font: inherit; font-size: .75rem; }
.category-reel-rail button[aria-pressed="true"] .story-line-caption strong { color: var(--console-accent); }
.episode-section-label { color: var(--console-muted); font-size: .75rem; white-space: nowrap; }
.episode-console .archive-breadcrumb { display: none; }
.archive-console.episode-console .archive-toolbar { gap: 8px 12px; justify-content: flex-end; }
.episode-console .episode-phase select { min-height: 32px; padding: 5px 8px; border: 1px solid var(--console-edge); border-radius: 6px; background: #132c3b; color: var(--console-ink); font: inherit; font-size: .7rem; max-width: 160px; }
.episode-console .console-search { flex: 0 1 220px; min-width: 120px; min-height: 32px; margin: 0; padding-inline: 10px; }
.episode-console .console-search input { padding-block: 6px; font-size: .7rem; }
@media (max-width: 700px) {
  .episode-console .episode-section-label { display: none; }
  .episode-console .console-search { flex: 1 1 140px; }
}
@media (min-width: 701px) and (min-height: 640px) {
  .archive-console.episode-console > .story-heading { gap: 24px; margin-bottom: 8px; }
  .episode-console > .story-heading > div:first-child { flex: 0 1 auto; }
  .episode-console > .story-heading .console-utilities { margin-left: auto; }
  .episode-console > .archive-screen { overflow: visible; }
  .episode-console .archive-toolbar { justify-content: flex-end; }
  .episode-console .archive-toolbar > span { font-size: .65rem; }
  .archive-console.episode-console .reading-route:has(.episode-reading-guide) { flex-wrap: nowrap; align-items: center; padding: 0; }
  .archive-console.episode-console .reading-route .episode-reading-guide { flex: 1; }
  .episode-console .episode-storyline-strip { border-top: 0; }
  .archive-console.episode-console .story-line-layout.episode-layout {
    --episode-rack-height: clamp(280px, calc(100svh - 380px), 620px);
  }
  .archive-console.episode-console .story-line-layout.episode-layout .rack-card:not(.rack-bridge) {
    height: calc(100% - 64px);
    max-height: 460px;
    top: 53%;
    box-sizing: border-box;
  }
  .archive-console.episode-console .story-line-layout.episode-layout .rack-art { height: 0; max-height: none; min-height: 100px; flex: 1 1 0; }
  .episode-console .rack-art img { position: absolute; inset: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .story-line-list-move,
  .story-line-list-enter-active { transition: none; }
  .story-reel-reader-slot .story-reel-canister,
  .story-reel-reader-latch { transition: none; }
}
</style>
