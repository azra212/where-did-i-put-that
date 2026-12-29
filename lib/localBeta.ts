import Constants from "expo-constants";

export const isLocalBeta = Constants.expoConfig?.extra?.localOnlyBeta === true;
