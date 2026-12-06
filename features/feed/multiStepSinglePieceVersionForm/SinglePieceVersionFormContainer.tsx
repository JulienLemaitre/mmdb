import React, { useEffect } from "react";
import SinglePieceVersionSteps from "@/features/feed/multiStepSinglePieceVersionForm/SinglePieceVersionSteps";
import { getSinglePieceFormStepByRank } from "@/features/feed/multiStepSinglePieceVersionForm/stepsUtils";
import DebugBox from "@/ui/DebugBox";
import {
  updateSinglePieceVersionForm,
  useSinglePieceVersionForm,
} from "@/context/singlePieceVersionFormContext";
import {
  PersonInput,
  PersonState,
  PieceInput,
  PieceState,
  PieceVersionInput,
  PieceVersionState,
  TempoIndicationState,
} from "@/types/formTypes";
import { useFeedForm } from "@/context/feedFormContext";
import getPieceStateFromInput from "@/utils/getPieceStateFromInput";
import getPieceVersionStateFromInput from "@/utils/getPieceVersionStateFromInput";
import getPersonStateFromPersonInput from "@/utils/getPersonStateFromPersonInput";
import SinglePieceVersionFormSummary from "@/features/feed/multiStepSinglePieceVersionForm/SinglePieceVersionFormSummary";
import { CollectionPieceVersionsFormState } from "@/types/collectionPieceVersionFormTypes";
import { useFormStorageKeys } from "@/context/formSessionContext";
import { debug, prodLog } from "@/utils/debugLogger";
import { localStorageRemoveItem } from "@/utils/localStorage";
import { commitSinglePieceVersionFormToFeedForm } from "@/utils/commitSinglePieceVersionFormToFeedForm";
import { getNewUuid } from "@/utils/getNewUuid";

type SinglePieceVersionFormProps = {
  onFormClose: () => void;
  onSubmit?: (payload: any, options?: { isUpdateMode?: boolean }) => void;
  isCollectionMode?: boolean;
  isCollectionUpdateMode?: boolean;
  composer?: PersonState;
  newPieceDefaultTitle?: string;
  collectionId?: string;
  collectionFormState?: CollectionPieceVersionsFormState;
};

/**
 * This component will go throw the process of creating a single PieceVersion.
 * It is used in one of these two contexts:
 * - in the feedForm, when the user clicks on the "Add a single Piece" button.
 * - in the collectionPieceVersionsForm, when the user clicks on the "Add a single Piece" button.
 * Composer, piece and pieceVersion can be selected among existing values from the database, or created if it does not exist yet.
 */
const SinglePieceVersionFormContainer = ({
  onFormClose,
  onSubmit,
  isCollectionMode,
  isCollectionUpdateMode,
  composer,
  newPieceDefaultTitle,
  collectionId,
  collectionFormState,
}: SinglePieceVersionFormProps) => {
  const { dispatch: feedFormDispatch, state: feedFormState } = useFeedForm();
  const storageKeys = useFormStorageKeys();
  const {
    dispatch,
    state: singlePieceVersionFormState,
    currentStepRank,
  } = useSinglePieceVersionForm();

  // Deduce isUpdateMode from context state
  const mMSourceOnPieceVersionRank =
    singlePieceVersionFormState.formInfo.mMSourceOnPieceVersionRank;
  const isUpdateMode = typeof mMSourceOnPieceVersionRank === "number";

  const currentStep = getSinglePieceFormStepByRank(currentStepRank);
  const StepFormComponent = currentStep.Component;

  const hasCollectionJustBeenCreated = !!(
    collectionId && collectionFormState?.collection?.isNew
  );
  const isPreexistingCollectionEdit =
    isCollectionMode && !hasCollectionJustBeenCreated;

  // For Collection Form, we to populate state and skip form steps
  useEffect(() => {
    // For collection creation AND update of a newly created collection, we dispatch composerId value and go to the next step: "piece"
    if (
      isCollectionMode &&
      !isPreexistingCollectionEdit &&
      composer &&
      currentStepRank === 0
    ) {
      debug.info(
        `[SinglePieceVersionFormContainer in Collection] auto-complete the "composer" step and go to the next step = piece`,
        composer,
      );
      updateSinglePieceVersionForm(dispatch, "composer", {
        value: composer,
        next: true,
      });
    }

    // For edit and update of a pre-existing collection, we just go to step 2 = "pieceVersion"
    if (isPreexistingCollectionEdit && currentStepRank < 2) {
      debug.info(
        `[goToStep 2] isPreexistingCollectionEdit && currentStepRank < 2`,
      );
      updateSinglePieceVersionForm(dispatch, "goToStep", {
        stepRank: 2,
      });
    }
  }, [
    composer,
    currentStepRank,
    dispatch,
    isCollectionMode,
    isCollectionUpdateMode,
    hasCollectionJustBeenCreated,
    isPreexistingCollectionEdit,
  ]);

  ////////////////// COMPOSER ////////////////////

  const selectedComposerId = singlePieceVersionFormState?.composer?.id;

  const onInitComposerCreation = () => {
    updateSinglePieceVersionForm(dispatch, "composer", {
      value: undefined,
    });
  };
  const onComposerCreated = (composer: PersonInput) => {
    const previousComposer = selectedComposerId
      ? singlePieceVersionFormState?.composer ||
        feedFormState.persons?.find((p) => p.id === selectedComposerId)
      : undefined;
    const newComposer: PersonState = getPersonStateFromPersonInput({
      ...previousComposer,
      ...composer,
      ...(selectedComposerId ? { id: selectedComposerId } : {}),
    });
    newComposer.isNew = true;
    updateSinglePieceVersionForm(dispatch, "composer", {
      value: newComposer,
      next: true,
    });
  };

  const onComposerSelect = (composer: PersonState) => {
    updateSinglePieceVersionForm(dispatch, "composer", {
      value: composer,
      next: true,
    });
  };

  const onCancelComposerCreation = () => {
    if (singlePieceVersionFormState.composer?.isNew) {
      // Case: coming back after having first submitted the new composer and now canceling it. All in the same singlePieceVersionForm.
      updateSinglePieceVersionForm(dispatch, "composer", {
        value: undefined,
      });
    }
  };

  //////////////////// PIECE ////////////////////

  const selectedPieceId = singlePieceVersionFormState?.piece?.id;

  const onInitPieceCreation = () => {
    updateSinglePieceVersionForm(dispatch, "piece", {
      value: undefined,
    });
  };

  const onPieceCreated = async (data: PieceInput) => {
    // Front input values validation is successful at this point.
    debug.info("[onPieceCreated] data", data);

    const pieceData = data;

    const composerId = pieceData.composerId || selectedComposerId;
    if (!composerId) {
      prodLog.error(
        "[onPieceCreated] OUPS: No composerId in pieceData or form state to link to the piece",
      );
      return;
    }

    const previousValue = selectedPieceId
      ? singlePieceVersionFormState?.piece ||
        feedFormState.pieces?.find((piece) => piece.id === selectedPieceId)
      : {};
    const finalValue = {
      ...previousValue,
      ...pieceData,
      composerId,
      ...(selectedPieceId ? { id: selectedPieceId } : {}),
    };

    // Remove null values from finalValue
    Object.keys(finalValue).forEach(
      // '== null' is true for undefined AND null values
      (key) => finalValue[key] == null && delete finalValue[key],
    );

    let pieceState = getPieceStateFromInput(finalValue);
    pieceState.isNew = true;

    if (isCollectionMode && collectionId && collectionFormState) {
      pieceState = {
        ...pieceState,
        collectionId,
        collectionRank:
          ((collectionFormState.mMSourceOnPieceVersions || []).length || 0) + 1,
      };
    }
    debug.info(
      `[onPieceCreated] pieceState (with potential collection value):`,
      pieceState,
    );

    updateSinglePieceVersionForm(dispatch, "piece", {
      value: pieceState,
      next: true,
    });
  };

  const onPieceSelect = (piece: PieceState) => {
    updateSinglePieceVersionForm(dispatch, "piece", {
      value: piece,
      next: true,
    });
  };

  const onCancelPieceCreation = () => {
    if (singlePieceVersionFormState.piece?.isNew) {
      // Case: coming back after having first submitted the new piece and now canceling it. All in the same singlePieceVersionForm.
      updateSinglePieceVersionForm(dispatch, "piece", {
        value: undefined,
      });
    }
  };

  /////////////////// PIECE VERSION ////////////////////

  const selectedPieceVersionId = singlePieceVersionFormState?.pieceVersion?.id;

  const onInitPieceVersionCreation = () => {
    updateSinglePieceVersionForm(dispatch, "pieceVersion", {
      value: undefined,
    });
  };

  const onInitPieceVersionCreationFromSelected = (
    pieceVersion: PieceVersionState,
  ) => {
    const newPieceVersion: PieceVersionState = {
      ...pieceVersion,
      id: getNewUuid(),
      isNew: true,
      movements: pieceVersion.movements.map((movement) => ({
        ...movement,
        id: getNewUuid(),
        sections: movement.sections.map((section) => ({
          ...section,
          id: getNewUuid(),
        })),
      })),
    };

    debug.info(
      "[onInitPieceVersionCreationFromSelected] New pieceVersion cloned from selected pieceVersion",
      newPieceVersion,
    );
    updateSinglePieceVersionForm(dispatch, "pieceVersion", {
      value: newPieceVersion,
    });
  };

  const onPieceVersionCreated = (data: PieceVersionInput) => {
    // Front input values validation is successful at this point.
    debug.info("[onPieceVersionCreated] data", data);

    if (!selectedPieceId) {
      prodLog.warn(
        `[onPieceVersionCreated] No selectedPieceId found - cannot create pieceVersion`,
      );
      return;
    }

    const pieceVersionData = data;
    // Remove null values from pieceVersionData
    Object.keys(pieceVersionData).forEach(
      // '== null' is true for undefined AND null values
      (key) => pieceVersionData[key] == null && delete pieceVersionData[key],
    );

    const pieceVersionState = getPieceVersionStateFromInput({
      pieceVersionInput: pieceVersionData,
      pieceVersionId: selectedPieceVersionId,
      pieceId: selectedPieceId,
    });
    pieceVersionState.isNew = true;
    debug.info("New pieceVersion to be stored in state", pieceVersionState);
    updateSinglePieceVersionForm(dispatch, "pieceVersion", {
      value: pieceVersionState,
      next: true,
    });
  };

  const onPieceVersionSelect = (pieceVersion: PieceVersionState) => {
    updateSinglePieceVersionForm(dispatch, "pieceVersion", {
      value: pieceVersion,
      next: true,
    });
  };

  const onCancelPieceVersionCreation = () => {
    if (singlePieceVersionFormState.pieceVersion?.isNew) {
      // Case: coming back after having first submitted the new pieceVersion and now canceling it. All in the same singlePieceVersionForm.
      updateSinglePieceVersionForm(dispatch, "pieceVersion", {
        value: undefined,
      });
    }

    updateSinglePieceVersionForm(dispatch, "goToPrevStep", {});
  };

  const onTempoIndicationCreated = (tempoIndication: TempoIndicationState) => {
    const newTempoIndication = { ...tempoIndication };
    newTempoIndication.isNew = true;
    updateSinglePieceVersionForm(dispatch, "tempoIndications", {
      array: [newTempoIndication],
    });
  };

  const onAddTempoIndication = (tempoIndication: TempoIndicationState) => {
    updateSinglePieceVersionForm(dispatch, "tempoIndications", {
      array: [tempoIndication],
    });
  };

  const onAddTempoIndicationList = (
    tempoIndicationList: TempoIndicationState[],
  ) => {
    updateSinglePieceVersionForm(dispatch, "tempoIndications", {
      array: tempoIndicationList,
    });
  };

  /////////////////// SUMMARY ////////////////////

  const onSubmitSourceOnPieceVersions = () => {
    if (!singlePieceVersionFormState.pieceVersion?.id) {
      debug.info(
        `[onSubmitSourceOnPieceVersions] ERROR: state.pieceVersion?.id SHOULD BE DEFINED`,
      );
      return;
    }

    // This is useful for submitting a pieceVersion to a collection form instead of the general feedForm
    if (typeof onSubmit === "function") {
      debug.info(`[SUBMIT] with provided onSubmit function`);
      onSubmit(singlePieceVersionFormState, { isUpdateMode });
    } else {
      commitSinglePieceVersionFormToFeedForm({
        singlePieceVersionFormState,
        feedFormState,
        feedFormDispatch,
        isUpdateMode,
        isCollectionMode,
        collectionFormState,
      });
    }

    // Reset localStorage
    debug.info(
      `[localStorage REMOVE] ${storageKeys.singlePieceVersionForm}`,
    );
    localStorageRemoveItem(storageKeys.singlePieceVersionForm);

    onFormClose();
  };

  return (
    <div className="w-full max-w-3xl">
      <div className="flex gap-3">
        <div className="flex-1">
          <h2 className="mb-3 text-3xl font-bold">{`${isUpdateMode ? "Update" : "Add"} a ${isCollectionMode ? `piece ${isUpdateMode ? "of" : "to"} the collection` : "single piece"}`}</h2>
          <SinglePieceVersionSteps
            isCollectionMode={isCollectionMode}
            isPreexistingCollectionEdit={isPreexistingCollectionEdit}
          />
        </div>
        <div className="width-1/3 pt-2">
          <SinglePieceVersionFormSummary isCollectionMode={isCollectionMode} />
        </div>
      </div>

      {StepFormComponent ? (
        <StepFormComponent
          onFormClose={onFormClose}
          isCollectionMode={isCollectionMode}
          isUpdateMode={isUpdateMode}
          feedFormState={feedFormState}
          singlePieceVersionFormState={singlePieceVersionFormState}
          // Composer
          selectedComposerId={singlePieceVersionFormState?.composer?.id}
          hasComposerJustBeenCreated={
            !!singlePieceVersionFormState?.composer?.isNew
          }
          onComposerSelect={onComposerSelect}
          onInitComposerCreation={onInitComposerCreation}
          onCancelComposerCreation={onCancelComposerCreation}
          onComposerCreated={onComposerCreated}
          // Piece
          selectedPieceId={singlePieceVersionFormState?.piece?.id}
          hasPieceJustBeenCreated={!!singlePieceVersionFormState?.piece?.isNew}
          onPieceSelect={onPieceSelect}
          onInitPieceCreation={onInitPieceCreation}
          onCancelPieceCreation={onCancelPieceCreation}
          onPieceCreated={onPieceCreated}
          newPieceDefaultTitle={newPieceDefaultTitle}
          // PieceVersion
          selectedPieceVersionId={singlePieceVersionFormState?.pieceVersion?.id}
          hasPieceVersionJustBeenCreated={
            !!singlePieceVersionFormState?.pieceVersion?.isNew
          }
          onInitPieceVersionCreation={onInitPieceVersionCreation}
          onInitPieceVersionCreationFromSelected={
            onInitPieceVersionCreationFromSelected
          }
          onCancelPieceVersionCreation={onCancelPieceVersionCreation}
          onAddTempoIndication={onAddTempoIndication}
          onAddTempoIndicationList={onAddTempoIndicationList}
          onTempoIndicationCreated={onTempoIndicationCreated}
          onPieceVersionCreated={onPieceVersionCreated}
          onPieceVersionSelect={onPieceVersionSelect}
          // Summary
          onSubmitSourceOnPieceVersions={onSubmitSourceOnPieceVersions}
        />
      ) : (
        <div>Nothing to show...</div>
      )}

      <DebugBox
        title="Single Piece form state"
        stateObject={singlePieceVersionFormState}
        shouldExpandNode={(level) => level < 3}
      />
    </div>
  );
};

export default SinglePieceVersionFormContainer;
