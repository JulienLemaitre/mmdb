import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { FormSessionProvider } from "@/context/formSessionContext";
import { FeedFormProvider } from "@/context/feedFormContext";
import {
  SinglePieceVersionFormProvider,
  updateSinglePieceVersionForm,
  useSinglePieceVersionForm,
} from "@/context/singlePieceVersionFormContext";
import {
  CollectionPieceVersionsFormProvider,
  updateCollection,
  useCollectionPieceVersionsForm,
} from "@/context/collectionPieceVersionForm/collectionPieceVersionsFormContext";
import SourceOnPieceVersionFormContainer from "@/features/feed/multiStepMMSourceForm/components/SourceOnPieceVersionFormContainer";
import ResetAllForms from "@/features/feed/ResetAllForms";
import { FeedFormState } from "@/types/feedFormTypes";
import { FormSession } from "@/types/zodTypes";
import {
  COLLECTION_PIECE_VERSION_FORM_LOCAL_STORAGE_KEY,
  FEED_FORM_INITIAL_STATE,
  GET_REVIEW_STORAGE_KEYS,
  GET_SELF_EDIT_STORAGE_KEYS,
  SINGLE_PIECE_VERSION_FORM_LOCAL_STORAGE_KEY,
} from "@/utils/constants";
import {
  localStorageGetItem,
  localStorageSetItem,
} from "@/utils/localStorage";
import { PIECE_CATEGORY } from "@/prisma/client/enums";
import { SinglePieceVersionFormState } from "@/types/singlePieceVersionFormTypes";
import { CollectionPieceVersionsFormState } from "@/types/collectionPieceVersionFormTypes";

jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock("@/ui/DebugBox", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock(
  "@/features/feed/multiStepSinglePieceVersionForm/SinglePieceVersionFormContainer",
  () => ({
    __esModule: true,
    default: function MockSinglePieceVersionFormContainer() {
      const { state, dispatch } = useSinglePieceVersionForm();
      return (
        <div data-testid="mock-single-piece-form">
          <span data-testid="single-piece-title">
            {state.piece?.title ?? "EMPTY"}
          </span>
          <button
            type="button"
            onClick={() =>
              updateSinglePieceVersionForm(dispatch, "piece", {
                value: {
                  ...(state.piece ?? {
                    id: "piece-edited",
                    composerId: "composer-1",
                    title: "",
                  }),
                  title: "Brahms Piano Trio No. 1, Op. 8 (edited)",
                },
              })
            }
          >
            Edit Piece Title
          </button>
        </div>
      );
    },
  }),
);

jest.mock(
  "@/features/feed/multiStepCollectionPieceVersionsForm/CollectionPieceVersionsFormContainer",
  () => ({
    __esModule: true,
    default: function MockCollectionPieceVersionsFormContainer() {
      const { state, dispatch } = useCollectionPieceVersionsForm();
      return (
        <div data-testid="mock-collection-form">
          <span data-testid="collection-title">
            {state.collection?.title ?? "EMPTY"}
          </span>
          <button
            type="button"
            onClick={() => {
              updateCollection(dispatch, {
                value: {
                  composerId: "composer-1",
                },
              });
              updateCollection(dispatch, {
                value: {
                  id: "col-1",
                  title: "Edited Collection",
                },
              });
            }}
          >
            Edit Collection Title
          </button>
        </div>
      );
    },
  }),
);

const brahmsComposer = {
  id: "composer-brahms",
  firstName: "Johannes",
  lastName: "Brahms",
  birthYear: 1833,
  deathYear: 1897,
};

const brahmsPiece = {
  id: "piece-brahms-op8",
  title: "Piano Trio No. 1, Op. 8",
  composerId: brahmsComposer.id,
};

const brahmsPieceVersion = {
  id: "pv-brahms-op8",
  pieceId: brahmsPiece.id,
  category: PIECE_CATEGORY.CHAMBER_INSTRUMENTAL,
  movements: [
    {
      id: "mvt-1",
      rank: 1,
      key: "B_MAJOR" as const,
      sections: [
        {
          id: "sec-1",
          rank: 1,
          metreNumerator: 4,
          metreDenominator: 4,
          isCommonTime: false,
          isCutTime: false,
          fastestStructuralNotesPerBar: 4,
          fastestStaccatoNotesPerBar: null,
          fastestRepeatedNotesPerBar: null,
          fastestOrnamentalNotesPerBar: null,
          isFastestStructuralNoteBelCanto: false,
          tempoIndicationId: "ti-1",
        },
      ],
    },
  ],
};

const reviewFeedInitialState: FeedFormState = {
  ...FEED_FORM_INITIAL_STATE,
  formInfo: {
    currentStepRank: 3,
    introDone: true,
    allSourceOnPieceVersionsDone: true,
  },
  persons: [brahmsComposer],
  pieces: [brahmsPiece],
  pieceVersions: [brahmsPieceVersion],
  tempoIndications: [{ id: "ti-1", text: "Allegro con brio" }],
  mMSourceOnPieceVersions: [{ pieceVersionId: brahmsPieceVersion.id, rank: 1 }],
};

const reviewSession: FormSession = {
  mode: "review",
  review: {
    reviewId: "rev-brahms",
    reviewerId: "reviewer-1",
    mMSourceId: "source-brahms",
    overallComment: null,
  },
  globallyReviewed: {
    personIds: [],
    organizationIds: [],
    collectionIds: [],
    pieceIds: [],
    pieceVersionIds: [],
  },
};

describe("Sub-form localStorage isolation across review, self-edit, and data-entering modes", () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = jest.fn(function (
      this: HTMLDialogElement,
    ) {
      this.setAttribute("open", "");
    });
    HTMLDialogElement.prototype.close = jest.fn(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute("open");
    });
  });

  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  it("isolates an in-progress review single-piece edit from /feed and preserves it after ResetAllForms", async () => {
    const reviewKeys = GET_REVIEW_STORAGE_KEYS("rev-brahms");

    // 1. Reviewer opens Brahms piece in edit mode inside /review/rev-brahms and edits it without submitting
    const { unmount: unmountReview } = render(
      <FormSessionProvider session={reviewSession}>
        <FeedFormProvider
          storageKey={reviewKeys.feedForm}
          initialState={reviewFeedInitialState}
        >
          <SourceOnPieceVersionFormContainer
            mMSourceOnPieceVersions={
              reviewFeedInitialState.mMSourceOnPieceVersions
            }
            onSubmit={jest.fn()}
          />
        </FeedFormProvider>
      </FormSessionProvider>,
    );

    // Click the Edit button on Brahms piece row
    const editPieceButton = screen
      .getAllByRole("button")
      .find((btn) => btn.className.includes("hover:bg-accent"));
    expect(editPieceButton).toBeTruthy();
    fireEvent.click(editPieceButton!);

    expect(screen.getByTestId("single-piece-title")).toHaveTextContent(
      "Piano Trio No. 1, Op. 8",
    );

    // Make an edit inside the sub-form
    fireEvent.click(screen.getByRole("button", { name: "Edit Piece Title" }));
    expect(screen.getByTestId("single-piece-title")).toHaveTextContent(
      "Brahms Piano Trio No. 1, Op. 8 (edited)",
    );

    // Verify the sub-form draft was written ONLY to the review-scoped key, NOT the global key
    const savedReviewSubForm =
      localStorageGetItem<SinglePieceVersionFormState>(
        reviewKeys.singlePieceVersionForm,
      );
    expect(savedReviewSubForm?.piece?.title).toBe(
      "Brahms Piano Trio No. 1, Op. 8 (edited)",
    );
    expect(
      localStorageGetItem(SINGLE_PIECE_VERSION_FORM_LOCAL_STORAGE_KEY),
    ).toBeNull();

    // Reviewer navigates away from the review
    unmountReview();

    // 2. Reviewer opens /feed (data-entering mode) and starts entering a new piece
    const { unmount: unmountFeed } = render(
      <FeedFormProvider>
        <SourceOnPieceVersionFormContainer
          mMSourceOnPieceVersions={[]}
          onSubmit={jest.fn()}
        />
        <ResetAllForms />
      </FeedFormProvider>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Add a single piece/i }),
    );

    // Brahms data must NOT leak into /feed
    expect(screen.getByTestId("single-piece-title")).toHaveTextContent("EMPTY");

    // 3. Reviewer clears forms in /feed ("Reset all forms data")
    fireEvent.click(screen.getByText("Reset all forms data"));
    const confirmBtn = await screen.findByText("Confirm");
    fireEvent.click(confirmBtn);

    // Review drafts must remain intact in localStorage
    expect(
      localStorageGetItem<SinglePieceVersionFormState>(
        reviewKeys.singlePieceVersionForm,
      )?.piece?.title,
    ).toBe("Brahms Piano Trio No. 1, Op. 8 (edited)");
    expect(localStorageGetItem(reviewKeys.feedForm)).not.toBeNull();

    unmountFeed();

    // 4. Reviewer returns to /review/rev-brahms: their in-progress piece edit is restored!
    render(
      <FormSessionProvider session={reviewSession}>
        <FeedFormProvider
          storageKey={reviewKeys.feedForm}
          initialState={reviewFeedInitialState}
        >
          <SourceOnPieceVersionFormContainer
            mMSourceOnPieceVersions={
              reviewFeedInitialState.mMSourceOnPieceVersions
            }
            onSubmit={jest.fn()}
          />
        </FeedFormProvider>
      </FormSessionProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("single-piece-title")).toHaveTextContent(
        "Brahms Piano Trio No. 1, Op. 8 (edited)",
      );
    });
  });

  it("scopes collection sub-form storage and cleanup to the active session", () => {
    const selfEditSession: FormSession = {
      mode: "self-source-edit",
      selfEdit: {
        mMSourceId: "src-self-1",
        authorId: "user-1",
      },
    };
    const selfEditKeys = GET_SELF_EDIT_STORAGE_KEYS("src-self-1");

    // Pre-populate unrelated global /feed collection draft
    localStorageSetItem(COLLECTION_PIECE_VERSION_FORM_LOCAL_STORAGE_KEY, {
      formInfo: { currentStepRank: 0 },
      collection: { title: "Feed Global Collection" },
    });

    render(
      <FormSessionProvider session={selfEditSession}>
        <FeedFormProvider
          storageKey={selfEditKeys.feedForm}
          initialState={FEED_FORM_INITIAL_STATE}
        >
          <SourceOnPieceVersionFormContainer
            mMSourceOnPieceVersions={[]}
            onSubmit={jest.fn()}
          />
        </FeedFormProvider>
      </FormSessionProvider>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Add a complete collection/i }),
    );

    // Must not hydrate from global /feed collection key
    expect(screen.getByTestId("collection-title")).toHaveTextContent("EMPTY");

    // Edit collection inside self-edit session
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Collection Title" }),
    );
    expect(
      localStorageGetItem<CollectionPieceVersionsFormState>(
        selfEditKeys.collectionPieceVersionForm,
      )?.collection?.title,
    ).toBe("Edited Collection");

    // Discard inside self-edit removes only self-edit key and keeps global /feed key
    fireEvent.click(
      screen.getByRole("button", { name: /Discard this whole collection/i }),
    );
    expect(
      localStorageGetItem(selfEditKeys.collectionPieceVersionForm),
    ).toBeNull();
    expect(
      localStorageGetItem<{ collection?: { title?: string } }>(
        COLLECTION_PIECE_VERSION_FORM_LOCAL_STORAGE_KEY,
      )?.collection?.title,
    ).toBe("Feed Global Collection");
  });

  it("does not contaminate explicit edit-mode initialState with stale localStorage data", () => {
    const singleKey = "test:edit-single";
    const collectionKey = "test:edit-collection";

    // Pre-populate stale drafts in the same keys
    localStorageSetItem(singleKey, {
      formInfo: { currentStepRank: 2 },
      composer: {
        id: "stale-composer",
        firstName: "Stale",
        lastName: "Composer",
        birthYear: 1700,
        deathYear: 1750,
      },
      piece: {
        id: "stale-piece",
        title: "Stale Piece Title",
        composerId: "stale-composer",
      },
    });
    localStorageSetItem(collectionKey, {
      formInfo: { currentStepRank: 2 },
      collection: {
        id: "stale-col",
        composerId: "stale-composer",
        title: "Stale Collection Title",
      },
      persons: [],
      pieces: [],
      pieceVersions: [],
      tempoIndications: [],
      mMSourceOnPieceVersions: [],
    });

    const explicitSingleInit: SinglePieceVersionFormState = {
      formInfo: { currentStepRank: 0, mMSourceOnPieceVersionRank: 1 },
      composer: brahmsComposer,
      piece: brahmsPiece,
      pieceVersion: brahmsPieceVersion,
      tempoIndications: [],
    };

    const explicitCollectionInit: CollectionPieceVersionsFormState = {
      formInfo: {
        currentStepRank: 0,
        collectionFirstMMSourceOnPieceVersionRank: 1,
      },
      collection: {
        id: "fresh-col",
        composerId: brahmsComposer.id,
        title: "Fresh Collection Title",
      },
      persons: [brahmsComposer],
      pieces: [],
      pieceVersions: [],
      tempoIndications: [],
      mMSourceOnPieceVersions: [],
    };

    function Probe() {
      const single = useSinglePieceVersionForm();
      const collection = useCollectionPieceVersionsForm();
      return (
        <div>
          <span data-testid="probe-single-composer">
            {single.state.composer?.lastName}
          </span>
          <span data-testid="probe-single-piece">
            {single.state.piece?.title}
          </span>
          <span data-testid="probe-collection-title">
            {collection.state.collection?.title}
          </span>
          <button
            type="button"
            onClick={() =>
              updateSinglePieceVersionForm(single.dispatch, "goToStep", {
                stepRank: 1,
              })
            }
          >
            Next Single Step
          </button>
          <button
            type="button"
            onClick={() =>
              updateCollection(collection.dispatch, {
                value: {
                  id: "fresh-col",
                  composerId: brahmsComposer.id,
                  title: "Updated Fresh Collection Title",
                },
              })
            }
          >
            Update Collection
          </button>
        </div>
      );
    }

    render(
      <SinglePieceVersionFormProvider
        storageKey={singleKey}
        initialState={explicitSingleInit}
      >
        <CollectionPieceVersionsFormProvider
          storageKey={collectionKey}
          initialState={explicitCollectionInit}
        >
          <Probe />
        </CollectionPieceVersionsFormProvider>
      </SinglePieceVersionFormProvider>,
    );

    // Mount must keep explicit initialState (not overwritten by stale collection/single drafts)
    expect(screen.getByTestId("probe-single-composer")).toHaveTextContent(
      "Brahms",
    );
    expect(screen.getByTestId("probe-single-piece")).toHaveTextContent(
      "Piano Trio No. 1, Op. 8",
    );
    expect(screen.getByTestId("probe-collection-title")).toHaveTextContent(
      "Fresh Collection Title",
    );

    // First dispatch must not merge stale localStorage into explicit initialState
    fireEvent.click(screen.getByRole("button", { name: "Next Single Step" }));
    expect(screen.getByTestId("probe-single-composer")).toHaveTextContent(
      "Brahms",
    );
    expect(screen.getByTestId("probe-single-piece")).toHaveTextContent(
      "Piano Trio No. 1, Op. 8",
    );

    fireEvent.click(screen.getByRole("button", { name: "Update Collection" }));
    expect(screen.getByTestId("probe-collection-title")).toHaveTextContent(
      "Updated Fresh Collection Title",
    );
  });
});
