namespace Loci {
  export interface PersistentFileHandle extends FileSystemFileHandle {
    queryPermission(options?: {
      mode?: 'read' | 'readwrite';
    }): Promise<PermissionState>;
    requestPermission(options?: {
      mode?: 'read' | 'readwrite';
    }): Promise<PermissionState>;
  }

  export interface RecentProject {
    id: string;
    videoName: string;
    sidecarName: string | null;
    videoHandle: PersistentFileHandle;
    sidecarHandle: PersistentFileHandle | null;
    lastOpened: number;
  }

  interface FilePickerWindow extends Window {
    showOpenFilePicker?: (options?: {
      multiple?: boolean;
      types?: Array<{ description: string; accept: Record<string, string[]> }>;
    }) => Promise<PersistentFileHandle[]>;
  }

  const LEGACY_PROJECT_DATABASE = 'chaptervault_recent_projects';
  const PROJECT_DATABASE = 'loci_recent_projects';
  const PROJECT_STORE = 'projects';
  const MAX_RECENT_PROJECTS = 6;

  function openDatabase(
    name: string,
    createStore: boolean,
  ): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        if (
          createStore &&
          !request.result.objectStoreNames.contains(PROJECT_STORE)
        ) {
          request.result.createObjectStore(PROJECT_STORE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(
          request.error ?? new Error('Could not open recent projects database'),
        );
    });
  }

  async function migrateLegacyProjects(database: IDBDatabase): Promise<void> {
    const legacyDatabase = await openDatabase(LEGACY_PROJECT_DATABASE, false);
    if (!legacyDatabase.objectStoreNames.contains(PROJECT_STORE)) {
      legacyDatabase.close();
      return;
    }

    const [legacyProjects, currentProjects] = await Promise.all([
      new Promise<RecentProject[]>((resolve, reject) => {
        const transaction = legacyDatabase.transaction(
          PROJECT_STORE,
          'readonly',
        );
        const request = transaction.objectStore(PROJECT_STORE).getAll();
        request.onsuccess = () => resolve(request.result as RecentProject[]);
        request.onerror = () =>
          reject(
            request.error ?? new Error('Could not read legacy recent projects'),
          );
      }),
      new Promise<RecentProject[]>((resolve, reject) => {
        const transaction = database.transaction(PROJECT_STORE, 'readonly');
        const request = transaction.objectStore(PROJECT_STORE).getAll();
        request.onsuccess = () => resolve(request.result as RecentProject[]);
        request.onerror = () =>
          reject(request.error ?? new Error('Could not read recent projects'));
      }),
    ]);
    legacyDatabase.close();

    const currentById = new Map(
      currentProjects.map((project) => [project.id, project]),
    );
    const projectsToMigrate = legacyProjects.filter((legacyProject) => {
      const currentProject = currentById.get(legacyProject.id);
      return (
        !currentProject || legacyProject.lastOpened > currentProject.lastOpened
      );
    });

    if (projectsToMigrate.length === 0) return;

    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(PROJECT_STORE, 'readwrite');
      const store = transaction.objectStore(PROJECT_STORE);
      projectsToMigrate.forEach((project) => store.put(project));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(
          transaction.error ?? new Error('Could not migrate recent projects'),
        );
      transaction.onabort = () =>
        reject(
          transaction.error ?? new Error('Could not migrate recent projects'),
        );
    });
  }

  async function getDatabase(): Promise<IDBDatabase> {
    const database = await openDatabase(PROJECT_DATABASE, true);
    await migrateLegacyProjects(database);
    return database;
  }

  async function getRecentProjectRecords(): Promise<RecentProject[]> {
    const database = await getDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(PROJECT_STORE, 'readonly');
      const request = transaction.objectStore(PROJECT_STORE).getAll();
      request.onsuccess = () => {
        const projects = request.result as RecentProject[];
        resolve(projects.sort((a, b) => b.lastOpened - a.lastOpened));
      };
      request.onerror = () =>
        reject(request.error ?? new Error('Could not load recent projects'));
      transaction.oncomplete = () => database.close();
      transaction.onerror = () =>
        reject(
          transaction.error ?? new Error('Could not load recent projects'),
        );
    });
  }

  export async function rememberRecentProject(
    videoHandle: PersistentFileHandle,
    sidecarHandle: PersistentFileHandle | null,
  ): Promise<void> {
    const existingProjects = await getRecentProjectRecords();
    let existingProject: RecentProject | undefined;
    for (const project of existingProjects) {
      if (await videoHandle.isSameEntry(project.videoHandle)) {
        existingProject = project;
        break;
      }
    }

    const database = await getDatabase();
    const project: RecentProject = {
      id: existingProject?.id ?? crypto.randomUUID(),
      videoName: videoHandle.name,
      sidecarName: sidecarHandle?.name ?? null,
      videoHandle,
      sidecarHandle,
      lastOpened: Date.now(),
    };

    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(PROJECT_STORE, 'readwrite');
      const store = transaction.objectStore(PROJECT_STORE);
      store.put(project);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('Could not save recent project'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Could not save recent project'));
    });
    database.close();

    const projects = await getRecentProjectRecords();
    if (projects.length > MAX_RECENT_PROJECTS) {
      const staleProjects = projects.slice(MAX_RECENT_PROJECTS);
      const cleanupDatabase = await getDatabase();
      await new Promise<void>((resolve, reject) => {
        const transaction = cleanupDatabase.transaction(
          PROJECT_STORE,
          'readwrite',
        );
        const store = transaction.objectStore(PROJECT_STORE);
        staleProjects.forEach((staleProject) => store.delete(staleProject.id));
        transaction.oncomplete = () => resolve();
        transaction.onerror = () =>
          reject(
            transaction.error ??
              new Error('Could not clean up recent projects'),
          );
      });
      cleanupDatabase.close();
    }

    await renderRecentProjects();
  }

  export async function restoreRecentProject(
    project: RecentProject,
    openFiles: (video: File, sidecar: File | null) => Promise<void>,
  ): Promise<void> {
    await openRecentProjectFiles(project, openFiles);
    await rememberRecentProject(project.videoHandle, project.sidecarHandle);
  }

  export async function openRecentProjectFiles(
    project: RecentProject,
    openFiles: (video: File, sidecar: File | null) => Promise<void>,
  ): Promise<void> {
    const video = await getReadableFile(project.videoHandle);
    const sidecar = project.sidecarHandle
      ? await getReadableFile(project.sidecarHandle)
      : null;
    await openFiles(video, sidecar);
  }

  async function getReadableFile(handle: PersistentFileHandle): Promise<File> {
    const permissionOptions = { mode: 'read' as const };
    const permission = await handle.queryPermission(permissionOptions);
    const granted =
      permission === 'granted'
        ? permission
        : await handle.requestPermission(permissionOptions);
    if (granted !== 'granted') {
      throw new Error(`Permission to open ${handle.name} was not granted`);
    }
    return handle.getFile();
  }

  export async function openRecentProject(id: string): Promise<void> {
    const projects = await getRecentProjectRecords();
    const project = projects.find((item) => item.id === id);
    if (!project) throw new Error('This recent project is no longer available');

    await restoreRecentProject(project, async (video, sidecar) => {
      loadLocalVideoFile(video, project.videoHandle, project.sidecarHandle);
      if (sidecar) {
        const imported = await handleImportFile(
          sidecar,
          project.sidecarName ?? sidecar.name,
        );
        if (!imported) {
          state.currentSidecarHandle = null;
          throw new Error(`Could not load comments from ${sidecar.name}`);
        }
      }
    });
  }

  export async function deleteRecentProject(id: string): Promise<void> {
    const database = await getDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(PROJECT_STORE, 'readwrite');
      transaction.objectStore(PROJECT_STORE).delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(
          transaction.error ?? new Error('Could not delete recent project'),
        );
      transaction.onabort = () =>
        reject(
          transaction.error ?? new Error('Could not delete recent project'),
        );
    });
    database.close();
    await renderRecentProjects();
  }

  export async function chooseImportFile(
    fallbackInput: HTMLInputElement,
  ): Promise<void> {
    const picker = (window as FilePickerWindow).showOpenFilePicker;
    if (!picker) {
      fallbackInput.click();
      return;
    }

    try {
      const [handle] = await picker({
        multiple: false,
        types: [
          {
            description: 'Chapter JSON',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      if (!handle) return;

      const imported = await handleImportFile(await handle.getFile());
      if (imported) {
        state.currentSidecarHandle = handle;
        if (state.currentVideoHandle) {
          await rememberRecentProject(state.currentVideoHandle, handle);
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      throw error;
    }
  }

  export async function renderRecentProjects(): Promise<void> {
    if (!('indexedDB' in window)) {
      els.recentProjectsList.innerHTML =
        '<p class="text-sm text-slate-500">Recent projects are not supported in this browser.</p>';
      return;
    }

    const projects = await getRecentProjectRecords();
    if (projects.length === 0) {
      const message = (window as FilePickerWindow).showOpenFilePicker
        ? 'No recent projects yet.'
        : 'Recent projects require a browser with local file access, such as Chrome or Edge.';
      els.recentProjectsList.innerHTML = `<p class="text-sm text-slate-500">${message}</p>`;
      return;
    }

    els.recentProjectsList.replaceChildren(
      ...projects.map((project) => {
        const card = document.createElement('div');
        card.className =
          'flex items-center gap-2 rounded-lg border border-studio-700 bg-white p-2 transition hover:border-indigo-400';
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.projectId = project.id;
        button.className = 'min-w-0 flex-1 px-2 py-1 text-left';
        const title = document.createElement('span');
        title.className = 'block truncate text-sm font-medium text-slate-800';
        title.textContent = project.videoName;
        const details = document.createElement('span');
        details.className = 'mt-1 block text-xs text-slate-500';
        details.textContent = project.sidecarName
          ? `Video and ${project.sidecarName}`
          : 'Video only';
        button.append(title, details);
        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.dataset.deleteProjectId = project.id;
        deleteButton.className =
          'shrink-0 rounded-md px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-50';
        deleteButton.textContent = 'Delete';
        deleteButton.setAttribute(
          'aria-label',
          `Delete recent project ${project.videoName}`,
        );
        card.append(button, deleteButton);
        return card;
      }),
    );
  }

  export async function chooseVideoFile(
    fallbackInput: HTMLInputElement,
  ): Promise<void> {
    const picker = (window as FilePickerWindow).showOpenFilePicker;
    if (!picker) {
      fallbackInput.click();
      return;
    }

    try {
      const handles = await picker({
        multiple: true,
        types: [
          {
            description: 'Video and chapter JSON files',
            accept: {
              'video/mp4': ['.mp4'],
              'video/webm': ['.webm'],
              'video/quicktime': ['.mov'],
              'video/x-m4v': ['.m4v'],
              'application/json': ['.json'],
            },
          },
        ],
      });
      const videoHandles = handles.filter(
        (handle) => !handle.name.toLowerCase().endsWith('.json'),
      );
      if (videoHandles.length !== 1) {
        if (videoHandles.length > 1)
          showToast('Choose one video and its matching JSON file');
        else if (handles.length > 0)
          showToast('Choose a video to start a project');
        return;
      }

      const videoHandle = videoHandles[0];
      const expectedSidecarName = getSidecarFilename(videoHandle.name);
      const jsonHandles = handles.filter((handle) =>
        handle.name.toLowerCase().endsWith('.json'),
      );
      const sidecarHandle =
        jsonHandles.find(
          (handle) =>
            handle.name.toLowerCase() === expectedSidecarName.toLowerCase(),
        ) ?? (jsonHandles.length === 1 ? jsonHandles[0] : undefined);
      if (jsonHandles.length > 1 && !sidecarHandle) {
        showToast(`Choose one JSON file matching ${videoHandle.name}`);
        return;
      }
      const videoFile = await videoHandle.getFile();
      if (!sidecarHandle) {
        loadLocalVideoFile(videoFile, videoHandle);
        await rememberRecentProject(videoHandle, null);
        return;
      }

      loadLocalVideoFile(videoFile, videoHandle, sidecarHandle);
      const sidecarFile = await sidecarHandle.getFile();
      const imported = await handleImportFile(sidecarFile, sidecarHandle.name);
      if (!imported) {
        state.currentSidecarHandle = null;
        await rememberRecentProject(videoHandle, null);
        return;
      }
      await rememberRecentProject(videoHandle, sidecarHandle);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      throw error;
    }
  }
}
